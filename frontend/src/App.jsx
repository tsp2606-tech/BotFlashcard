import React, { useState, useEffect } from 'react';
import { BookOpen, Layers, HelpCircle, Upload, Sparkles, CheckCircle2, Trash2 } from 'lucide-react';
import FlashcardSection from './components/FlashcardSection.jsx';
import MCQSection from './components/MCQSection.jsx';
import UploadSection from './components/UploadSection.jsx';
import { MOCK_LESSON } from './mockData.js';

export default function App() {
  const [activeTab, setActiveTab] = useState('flashcards'); // 'upload' | 'flashcards' | 'mcq' | 'summary'
  const [lesson, setLesson] = useState(MOCK_LESSON);
  const [reviewStats, setReviewStats] = useState(null);
  const [userId, setUserId] = useState(null);
  const [loading, setLoading] = useState(false);

  // Nhận userId từ URL query parameter (?user=123456) hoặc từ Telegram WebApp context
  useEffect(() => {
    // Kích hoạt Telegram WebApp nếu chạy bên trong Telegram
    if (window.Telegram?.WebApp) {
      const tg = window.Telegram.WebApp;
      tg.ready();
      tg.expand();
      
      // Lấy User ID tự động từ tài khoản Telegram
      const tgUserId = tg.initDataUnsafe?.user?.id;
      if (tgUserId) {
        setUserId(String(tgUserId));
        fetchUserData(String(tgUserId));
        return;
      }
    }

    const params = new URLSearchParams(window.location.search);
    const u = params.get('user');
    if (u) {
      setUserId(u);
      fetchUserData(u);
    }
  }, []);

  const fetchUserData = async (uId) => {
    setLoading(true);
    try {
      const res = await fetch(`http://localhost:5000/api/study/${uId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.flashcards?.length > 0 || data.mcqs?.length > 0) {
          setLesson({
            lesson_id: `user_${uId}`,
            title: `Bộ Học Liệu Cá Nhân (${data.lessons?.length || 1} bài học)`,
            source_kind: 'telegram',
            summary: data.lessons?.flatMap((l) => l.summary || []) || [],
            flashcards: data.flashcards || [],
            mcqs: data.mcqs || []
          });
        }
      }
    } catch (err) {
      console.warn('Không thể kết nối StudyBackend, dùng dữ liệu demo:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleUploadSuccess = (data) => {
    if (data && data.flashcards) {
      setLesson(data);
    } else {
      setLesson(MOCK_LESSON);
    }
    setActiveTab('flashcards');
  };

  const handleDeleteAll = async () => {
    if (!userId) {
      alert('Chế độ Demo không có dữ liệu máy chủ để xóa. Hãy gửi /xoa trên Telegram bot.');
      return;
    }
    if (confirm('Bạn có chắc chắn muốn xóa toàn bộ học liệu và hủy link này không?')) {
      try {
        const res = await fetch(`http://localhost:5000/api/study/${userId}`, { method: 'DELETE' });
        if (res.ok) {
          alert('Đã xóa thành công toàn bộ dữ liệu.');
          setLesson(MOCK_LESSON);
        }
      } catch (e) {
        alert('Lỗi kết nối khi xóa: ' + e.message);
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-xl shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-extrabold text-slate-900 leading-tight">StudyAI Portal</h1>
              <p className="text-xs text-slate-500 font-medium">
                {userId ? `Client ID: ${userId}` : 'Học Tập & Ôn Thi Thông Minh (Gemini AI)'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('flashcards')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeTab === 'flashcards'
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Flashcard ({lesson.flashcards?.length || 0})</span>
            </button>
            <button
              onClick={() => setActiveTab('mcq')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeTab === 'mcq'
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Trắc Nghiệm ({lesson.mcqs?.length || 0})</span>
            </button>
            <button
              onClick={() => setActiveTab('summary')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeTab === 'summary'
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Tóm Tắt</span>
            </button>
            {userId && (
              <button
                onClick={handleDeleteAll}
                title="Xóa toàn bộ dữ liệu của bạn"
                className="px-2 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa Hết</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-5xl mx-auto px-4 py-8 flex-1 w-full">
        {loading && (
          <div className="p-4 mb-4 bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs rounded-xl text-center">
            Đang tải dữ liệu học tập cá nhân của bạn...
          </div>
        )}

        {/* Banner tiêu đề bài giảng */}
        <div className="bg-gradient-to-r from-indigo-900 to-slate-900 text-white rounded-2xl p-6 mb-8 shadow-sm">
          <div className="flex flex-wrap justify-between items-start gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-300 bg-indigo-800/60 px-2.5 py-0.5 rounded-md">
                Chủ đề đang học
              </span>
              <h2 className="text-2xl font-extrabold mt-2 text-white">
                {lesson.title}
              </h2>
              <p className="text-xs text-indigo-200 mt-1">
                Mã bài: {lesson.lesson_id} • Nguồn: {lesson.source_kind?.toUpperCase()}
              </p>
            </div>
            {reviewStats && (
              <div className="bg-white/10 backdrop-blur border border-white/10 rounded-xl px-4 py-2 text-xs">
                <span className="text-slate-300">Lượt ôn vừa qua:</span>
                <p className="font-bold text-emerald-400 mt-0.5">
                  Nhớ: {reviewStats.known} / {reviewStats.total} ({Math.round((reviewStats.known / reviewStats.total) * 100)}%)
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Nội dung theo Tab */}
        {activeTab === 'upload' && (
          <UploadSection onUploadSuccess={handleUploadSuccess} />
        )}

        {activeTab === 'flashcards' && (
          <FlashcardSection
            cards={lesson.flashcards}
            onReviewFinish={(st) => setReviewStats(st)}
          />
        )}

        {activeTab === 'mcq' && (
          <MCQSection questions={lesson.mcqs} />
        )}

        {activeTab === 'summary' && (
          <div className="max-w-2xl mx-auto bg-white rounded-2xl p-6 md:p-8 border border-slate-200 shadow-sm space-y-4">
            <h3 className="text-xl font-bold text-slate-900 mb-2">Tóm Tắt Cốt Lõi Bài Giảng</h3>
            {lesson.summary?.map((item, idx) => (
              <div key={idx} className="p-4 bg-slate-50 border border-slate-100 rounded-xl">
                <p className="text-slate-800 font-medium text-sm leading-relaxed mb-2">
                  {item.text}
                </p>
                {item.quote && (
                  <div className="border-l-2 border-indigo-400 pl-3 text-xs text-slate-500 italic">
                    "{item.quote}"
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-400">
        Trợ Lý Học Tập Telegram Bot & Google Gemini API • D:\LearnFullStack\StudyBackend
      </footer>
    </div>
  );
}

