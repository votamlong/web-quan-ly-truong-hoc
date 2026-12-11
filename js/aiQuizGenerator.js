/**
 * EduCore Portal - AI Quiz Generator Engine
 * Hỗ trợ kết nối trực tiếp Google Gemini API hoặc OpenAI API bằng API Key cá nhân của giáo viên
 * (lưu hoàn toàn tại localStorage trình duyệt, tuyệt đối không đẩy lên GitHub).
 * Đồng thời có chế độ Tạo đề mẫu Offline giúp trải nghiệm ngay không cần Key.
 */

import { STORAGE_KEYS } from './config.js';

export const DEFAULT_AI_CONFIG = {
  provider: 'gemini', // 'gemini' | 'openai'
  apiKey: '',
  geminiModel: 'gemini-3.8-flash',
  openaiModel: 'gpt-4o-mini'
};

const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-2.0-flash',
  'gemini-2.0-flash-001',
  'gemini-2.0-flash-exp',
  'gemini-2.0-flash-lite'
]);

export function getAIConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.AI_CONFIG) || '{}');
    const merged = { ...DEFAULT_AI_CONFIG, ...saved };
    if (DEPRECATED_GEMINI_MODELS.has(String(merged.geminiModel || '').trim())) {
      merged.geminiModel = DEFAULT_AI_CONFIG.geminiModel;
      localStorage.setItem(STORAGE_KEYS.AI_CONFIG, JSON.stringify(merged));
    }
    return merged;
  } catch {
    return { ...DEFAULT_AI_CONFIG };
  }
}

export function saveAIConfig(partial) {
  const next = { ...getAIConfig(), ...partial };
  if (next.apiKey) next.apiKey = next.apiKey.trim();
  localStorage.setItem(STORAGE_KEYS.AI_CONFIG, JSON.stringify(next));
  return next;
}

function buildQuizPrompt({ topic, sourceContent, subjectName, questionCount, difficulty }) {
  return `Bạn là chuyên gia giáo dục Việt Nam. Hãy tạo chính xác ${questionCount} câu hỏi trắc nghiệm khách quan bằng tiếng Việt cho môn "${subjectName}".
- Chủ đề bài học: ${topic}
- Mức độ: ${difficulty}
${sourceContent ? `- Nội dung bài giảng tham khảo:\n"""\n${sourceContent.slice(0, 6000)}\n"""\n` : ''}
YÊU CẦU ĐỊNH DẠNG BẮT BUỘC:
Chỉ trả về duy nhất một mảng JSON hợp lệ (KHÔNG kèm markdown, KHÔNG kèm lời giải thích ngoài JSON) theo đúng schema sau:
[
  {
    "question": "Nội dung câu hỏi rõ ràng, chuẩn kiến thức?",
    "options": ["Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D"],
    "correctIndex": 0,
    "explanation": "Giải thích ngắn gọn tại sao đáp án này đúng."
  }
]
Lưu ý: mỗi câu phải có đúng 4 phần tử trong "options", "correctIndex" là số nguyên từ 0 đến 3, không lặp đáp án, không ghi tiền tố "A. ", "B. " trong chuỗi đáp án.`;
}

function extractQuestionsJSON(rawText) {
  let cleaned = (rawText || '').trim();
  // Loại bỏ ```json ... ``` nếu AI bọc code block
  cleaned = cleaned.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  const startIdx = cleaned.indexOf('[');
  const endIdx = cleaned.lastIndexOf(']');
  if (startIdx === -1 || endIdx === -1) {
    throw new Error('AI không trả về đúng định dạng mảng JSON câu hỏi.');
  }
  const parsed = JSON.parse(cleaned.slice(startIdx, endIdx + 1));
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('Danh sách câu hỏi trả về bị rỗng.');
  }
  return parsed.map((item, idx) => {
    const options = Array.isArray(item.options) && item.options.length === 4
      ? item.options.map(o => String(o).replace(/^[A-D][\.\)\:]\s*/i, '').trim())
      : ['Phương án 1', 'Phương án 2', 'Phương án 3', 'Phương án 4'];
    const correctIndex = Number.isInteger(item.correctIndex) && item.correctIndex >= 0 && item.correctIndex <= 3
      ? item.correctIndex
      : 0;
    return {
      question: String(item.question || `Câu hỏi số ${idx + 1}`).trim(),
      options,
      correctIndex,
      explanation: String(item.explanation || 'Đáp án đúng theo kiến thức trọng tâm bài học.').trim()
    };
  });
}

async function requestGeminiModel(apiKey, model, prompt) {
  const cleanModel = String(model || DEFAULT_AI_CONFIG.geminiModel).replace(/^models\//, '').trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.6,
        responseMimeType: 'application/json'
      }
    })
  });
  const data = await res.json();
  return { ok: res.ok, status: res.status, data, model: cleanModel };
}

async function callGeminiAPI(config, prompt) {
  const initialModel = config.geminiModel || DEFAULT_AI_CONFIG.geminiModel;
  let result = await requestGeminiModel(config.apiKey, initialModel, prompt);

  // Tự động nâng cấp nếu Google thông báo model cũ ngừng hỗ trợ và gợi ý model mới
  if (!result.ok) {
    const errMsg = result.data?.error?.message || '';
    const suggestedMatch = errMsg.match(/use\s+models\/([a-zA-Z0-9._-]+)/i);
    const fallbackModel = suggestedMatch ? suggestedMatch[1] : (initialModel !== DEFAULT_AI_CONFIG.geminiModel ? DEFAULT_AI_CONFIG.geminiModel : null);

    if (fallbackModel && fallbackModel !== result.model && /no longer available|not found|deprecated/i.test(errMsg)) {
      const retry = await requestGeminiModel(config.apiKey, fallbackModel, prompt);
      if (retry.ok) {
        saveAIConfig({ geminiModel: fallbackModel });
        result = retry;
      } else {
        throw new Error(retry.data?.error?.message || `Lỗi Google Gemini API (HTTP ${retry.status})`);
      }
    } else {
      throw new Error(errMsg || `Lỗi Google Gemini API (HTTP ${result.status})`);
    }
  }

  const text = result.data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini API không trả về nội dung.');
  return extractQuestionsJSON(text);
}

async function callOpenAIAPI(config, prompt) {
  const model = config.openaiModel || 'gpt-4o-mini';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.6,
      messages: [
        { role: 'system', content: 'Bạn là trợ lý soạn đề trắc nghiệm chuẩn chương trình GDPT Việt Nam. Chỉ trả về JSON hợp lệ.' },
        { role: 'user', content: prompt }
      ]
    })
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Lỗi OpenAI API (HTTP ${res.status})`);
  }
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error('OpenAI API không trả về nội dung.');
  return extractQuestionsJSON(text);
}

/**
 * Gọi AI thật (Gemini hoặc OpenAI) bằng API Key giáo viên cấu hình
 */
export async function generateQuizWithAI(params) {
  const config = getAIConfig();
  if (!config.apiKey) {
    throw new Error('Bạn chưa nhập API Key (Gemini hoặc OpenAI). Vui lòng nhập Key trong phần Cài đặt AI ngay phía trên hoặc dùng nút "Tạo đề mẫu Offline".');
  }
  const prompt = buildQuizPrompt(params);
  if (config.provider === 'openai') {
    return await callOpenAIAPI(config, prompt);
  }
  return await callGeminiAPI(config, prompt);
}

/**
 * Bộ sinh câu hỏi thông minh Offline (dựa trên nội dung/chủ đề) để giáo viên thử quy trình ngay khi chưa có API Key
 */
export function generateOfflineSampleQuiz({ topic, sourceContent, subjectName, questionCount = 5, difficulty = 'Thông hiểu' }) {
  const cleanTopic = (topic || 'Kiến thức trọng tâm').trim();
  const sentences = (sourceContent || '')
    .split(/[\.\n\!\?]+/)
    .map(s => s.trim())
    .filter(s => s.length > 25);

  const bank = [
    {
      question: `Trong môn ${subjectName}, khái niệm cốt lõi nào gắn liền với chủ đề "${cleanTopic}"?`,
      options: [
        `Bản chất, quy luật và ứng dụng thực tiễn của ${cleanTopic}`,
        'Chỉ ghi nhớ công thức mà không cần hiểu điều kiện áp dụng',
        'Một khái niệm không liên quan đến chương trình học',
        'Các giả định ngẫu nhiên không có căn cứ khoa học'
      ],
      correctIndex: 0,
      explanation: `Mục tiêu học tập chủ đề "${cleanTopic}" là nắm vững bản chất, quy luật và biết vận dụng vào giải quyết bài toán thực tiễn.`
    },
    {
      question: `Khi giải quyết bài tập mức độ "${difficulty}" về "${cleanTopic}", bước quan trọng đầu tiên học sinh cần thực hiện là gì?`,
      options: [
        'Đoán đáp án trước khi đọc đề bài',
        'Phân tích giả thiết, xác định đại lượng đã cho và yêu cầu bài toán',
        'Bỏ qua đơn vị và điều kiện xác định',
        'Sao chép kết quả từ bài toán khác'
      ],
      correctIndex: 1,
      explanation: 'Phân tích đúng giả thiết và điều kiện xác định giúp chọn phương pháp giải chính xác và tránh sai sót.'
    },
    {
      question: `Nhận định nào sau đây là ĐÚNG khi vận dụng kiến thức về "${cleanTopic}" (${subjectName})?`,
      options: [
        'Cần kiểm tra lại điều kiện biên và tính hợp lý của kết quả sau khi giải',
        'Mọi bài toán đều chỉ có duy nhất một cách giải cố định',
        'Không cần trình bày lập luận trong các câu hỏi tự luận mở rộng',
        'Kết quả cuối cùng không phụ thuộc vào dữ kiện đầu vào'
      ],
      correctIndex: 0,
      explanation: 'Kiểm tra điều kiện xác định và đối chiếu tính hợp lý của kết quả là bước chuẩn xác hóa lời giải.'
    },
    {
      question: `Ứng dụng thực tế nổi bật của chủ đề "${cleanTopic}" giúp học sinh phát triển năng lực nào?`,
      options: [
        'Tư duy phân tích, mô hình hóa và giải quyết vấn đề',
        'Ghi nhớ máy móc không cần suy luận',
        'Giảm khả năng làm việc nhóm',
        'Không có ứng dụng nào trong đời sống'
      ],
      correctIndex: 0,
      explanation: `Chương trình GDPT mới nhấn mạnh phát triển năng lực tư duy và giải quyết vấn đề thông qua "${cleanTopic}".`
    },
    {
      question: `Để đạt kết quả cao trong bài kiểm tra về "${cleanTopic}", cách ôn tập khoa học nhất là gì?`,
      options: [
        'Hệ thống hóa sơ đồ tư duy kết hợp luyện tập từ cơ bản đến nâng cao',
        'Chỉ đọc lướt tiêu đề 5 phút trước giờ thi',
        'Học thuộc lòng đáp án của một đề duy nhất',
        'Bỏ qua phần giải thích lỗi sai sau mỗi lần luyện đề'
      ],
      correctIndex: 0,
      explanation: 'Sơ đồ tư duy kết hợp luyện tập phân mức và rút kinh nghiệm từ lỗi sai mang lại hiệu quả ghi nhớ lâu dài.'
    },
    {
      question: `Trong quá trình thảo luận nhóm về "${cleanTopic}", yếu tố nào giúp nâng cao chất lượng bài học nhất?`,
      options: [
        'Phản biện tích cực dựa trên dẫn chứng khoa học và tôn trọng ý kiến',
        'Để một thành viên làm toàn bộ bài tập',
        'Tránh nêu câu hỏi khi chưa hiểu rõ khái niệm',
        'Bỏ qua các ví dụ minh họa thực tế'
      ],
      correctIndex: 0,
      explanation: 'Phản biện khoa học giúp học sinh hiểu sâu bản chất và phát hiện lỗ hổng kiến thức kịp thời.'
    }
  ];

  // Nếu giáo viên có dán nội dung bài giảng, tạo thêm câu hỏi bám trực tiếp vào câu trích từ bài giảng
  sentences.slice(0, 3).forEach((sent, idx) => {
    bank.unshift({
      question: `Theo nội dung bài giảng về "${cleanTopic}", phát biểu nào sau đây phản ánh đúng trọng tâm mục ${idx + 1}?`,
      options: [
        sent.length > 130 ? `${sent.slice(0, 127)}...` : sent,
        `Nội dung bài học phủ nhận hoàn toàn vai trò của ${cleanTopic}`,
        `Không có mối liên hệ nào giữa ${cleanTopic} và môn ${subjectName}`,
        'Tất cả các nhận định trên đều sai'
      ],
      correctIndex: 0,
      explanation: `Trích dẫn trực tiếp từ tài liệu bài giảng: "${sent}".`
    });
  });

  const count = Math.max(1, Math.min(20, Number(questionCount) || 5));
  const result = [];
  for (let i = 0; i < count; i++) {
    const tpl = bank[i % bank.length];
    result.push({
      question: i >= bank.length ? `[Mở rộng ${i + 1}] ${tpl.question}` : tpl.question,
      options: [...tpl.options],
      correctIndex: tpl.correctIndex,
      explanation: tpl.explanation
    });
  }
  return result;
}
