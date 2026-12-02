export const MOCK_LESSON = {
  lesson_id: "l101_triet_hoc_mac_lenin",
  title: "Triết Học Mác - Lênin: Quy luật Mâu Thuẫn",
  source_kind: "audio",
  created_at: "2026-11-27T14:00:00Z",
  needs_review: true,
  warnings: [
    "Dữ liệu mẫu demo giao diện; kiểm tra đối chiếu với bài giảng gốc của giảng viên."
  ],
  summary: [
    {
      text: "Mâu thuẫn là nguồn gốc và động lực của sự vận động, phát triển trong tự nhiên, xã hội và tư duy.",
      quote: "Mâu thuẫn là nguồn gốc và động lực bên trong của mọi sự vận động và phát triển."
    },
    {
      text: "Sự thống nhất và đấu tranh giữa các mặt đối lập tạo thành quy luật mâu thuẫn.",
      quote: "Mỗi sự vật, hiện tượng đều là một thể thống nhất của các mặt đối lập vừa nương tựa vừa bài trừ nhau."
    }
  ],
  flashcards: [
    {
      id: "c1",
      front: "Quy luật mâu thuẫn chỉ ra điều gì trong sự vận động và phát triển?",
      back: "Chỉ ra nguồn gốc và động lực bên trong của sự vận động, phát triển.",
      quote: "Quy luật vạch rõ nguồn gốc, động lực bên trong của sự phát triển."
    },
    {
      id: "c2",
      front: "Thế nào là hai mặt đối lập của mâu thuẫn?",
      back: "Là những mặt, những thuộc tính, những khuynh hướng vận động trái ngược nhau nhưng là điều kiện tồn tại của nhau.",
      quote: "Mặt đối lập là những mặt có khuynh hướng biến đổi trái ngược nhau trong cùng một sự vật."
    },
    {
      id: "c3",
      front: "Vai trò của đấu tranh giữa các mặt đối lập là gì?",
      back: "Là tuyệt đối, làm cho mâu thuẫn phát triển, đến đỉnh điểm thì chuyển hóa, giải quyết mâu thuẫn để cái mới ra đời.",
      quote: "Đấu tranh giữa các mặt đối lập là tuyệt đối, thúc đẩy sự chuyển hóa của sự vật."
    }
  ],
  mcqs: [
    {
      id: "q1",
      question: "Quy luật nào được V.I. Lênin coi là hạt nhân của phép biện chứng duy vật?",
      options: [
        "Quy luật chuyển hóa từ lượng thành chất",
        "Quy luật thống nhất và đấu tranh của các mặt đối lập",
        "Quy luật phủ định của phủ định",
        "Quy luật nhân quả"
      ],
      answer_index: 1,
      explanation: "Quy luật thống nhất và đấu tranh của các mặt đối lập vạch ra nguồn gốc, động lực của sự phát triển nên được xem là hạt nhân của phép biện chứng.",
      quote: "Quy luật mâu thuẫn là hạt nhân của phép biện chứng duy vật."
    },
    {
      id: "q2",
      question: "Theo quan điểm triết học, sự 'thống nhất' giữa các mặt đối lập mang tính chất gì?",
      options: [
        "Tính chất tuyệt đối, bất biến",
        "Tính chất tương đối, tạm thời",
        "Tính chất ngẫu nhiên, nhất thời",
        "Không tồn tại trên thực tế"
      ],
      answer_index: 1,
      explanation: "Thống nhất của các mặt đối lập là tương đối, gắn liền với trạng thái ổn định tạm thời của sự vật, trong khi đấu tranh là tuyệt đối.",
      quote: "Sự thống nhất của các mặt đối lập mang tính tương đối, tạm thời; đấu tranh là tuyệt đối."
    }
  ]
};

export const MOCK_LESSONS = [
  MOCK_LESSON,
  {
    lesson_id: "l102_tieng_anh_giao_tiep",
    title: "Tiếng Anh Học Thuật: Từ Vựng & Cấu Trúc",
    source_kind: "pdf",
    created_at: "2026-11-28T09:30:00Z",
    summary: [
      {
        text: "Các liên từ chuyển ý (However, Nevertheless, Consequently) giúp mạch lập luận học thuật chặt chẽ hơn.",
        quote: "Use transitional adverbs to connect contrasting or causal ideas clearly."
      }
    ],
    flashcards: [
      {
        id: "en_c1",
        front: "Nghĩa của từ 'Ubiquitous' trong văn phong học thuật là gì?",
        back: "Xuất hiện ở khắp mọi nơi, phổ biến rộng rãi.",
        wrong_options: [
          "Hiếm gặp và khó tìm thấy",
          "Tạm thời và dễ biến mất",
          "Mang tính bí mật nội bộ"
        ],
        quote: "Smartphones have become ubiquitous in modern university classrooms."
      },
      {
        id: "en_c2",
        front: "Cụm từ 'Mitigate the impact' mang ý nghĩa gì?",
        back: "Giảm thiểu tác động tiêu cực của một vấn đề.",
        wrong_options: [
          "Làm trầm trọng thêm hậu quả",
          "Phớt lờ hoàn toàn nguyên nhân",
          "Sao chép nguyên văn kết quả"
        ],
        quote: "Early preparation helps mitigate the impact of exam stress."
      }
    ],
    mcqs: []
  }
];
