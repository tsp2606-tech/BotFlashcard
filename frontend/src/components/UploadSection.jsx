import React, { useState } from 'react';
import { UploadCloud, FileAudio, FileText, Image, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';

export default function UploadSection({ onUploadSuccess }) {
  const [file, setFile] = useState(null);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setStatusMessage(null);
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setStatusMessage({ type: 'error', text: 'Vui lòng chọn file bài giảng hoặc ghi âm.' });
      return;
    }

    setLoading(true);
    setStatusMessage(null);

    // Nếu không có webhookUrl, kích hoạt demo mock mode
    if (!webhookUrl.trim()) {
      setTimeout(() => {
        setLoading(false);
        setStatusMessage({
          type: 'success',
          text: 'Chế độ Demo Mock: Đã nạp bài giảng mẫu thành công! (Chưa nhập Webhook n8n)'
        });
        if (onUploadSuccess) onUploadSuccess(null); // Load mock
      }, 1000);
      return;
    }

    try {
      const formData = new FormData();
      formData.append('data', file);
      formData.append('filename', file.name);

      const response = await fetch(webhookUrl, {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error(`Máy chủ trả về mã lỗi: ${response.status}`);
      }

      const result = await response.json();
      setLoading(false);
      setStatusMessage({ type: 'success', text: 'Đã tải lên và n8n AI đã xử lý thành công!' });
      if (onUploadSuccess) onUploadSuccess(result);
    } catch (err) {
      setLoading(false);
      setStatusMessage({
        type: 'error',
        text: `Lỗi kết nối Webhook: ${err.message}. Đã chuyển sang dữ liệu demo để tiếp tục ôn tập.`
      });
      if (onUploadSuccess) onUploadSuccess(null);
    }
  };

  return (
    <div className="max-w-xl mx-auto bg-white rounded-2xl p-6 md:p-8 border border-slate-200 shadow-sm">
      <h3 className="text-xl font-bold text-slate-800 mb-2">Tải Lên Bài Giảng & Ghi Âm</h3>
      <p className="text-sm text-slate-500 mb-6">
        Hỗ trợ file âm thanh (MP3, M4A, WAV), ảnh chụp bảng (JPG, PNG) và slide bài giảng (PDF).
      </p>

      <form onSubmit={handleUpload} className="space-y-4">
        {/* Vùng chọn file */}
        <label className="border-2 border-dashed border-indigo-200 hover:border-indigo-400 bg-indigo-50/30 hover:bg-indigo-50/60 rounded-2xl p-8 flex flex-col items-center justify-center cursor-pointer transition">
          <UploadCloud className="w-12 h-12 text-indigo-500 mb-3" />
          <span className="text-sm font-semibold text-slate-700 text-center">
            {file ? file.name : 'Nhấp để chọn file hoặc kéo thả vào đây'}
          </span>
          <span className="text-xs text-slate-400 mt-1">
            {file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : 'Âm thanh ≤19MB, Ảnh & PDF ≤4.5MB'}
          </span>
          <input
            type="file"
            className="hidden"
            accept="audio/*,image/*,.pdf"
            onChange={handleFileChange}
          />
        </label>

        {/* Cấu hình Webhook URL */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            n8n Webhook URL (Tùy chọn - để trống sẽ dùng Demo Mock):
          </label>
          <input
            type="url"
            placeholder="https://your-n8n-instance/webhook/study-gemini-ingest"
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {/* Thông báo trạng thái */}
        {statusMessage && (
          <div
            className={`p-3 rounded-xl text-xs flex items-start gap-2 ${
              statusMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold rounded-xl transition flex items-center justify-center gap-2"
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{loading ? 'Đang Xử Lý Bằng Gemini AI...' : 'Tải Lên & Tạo Học Liệu'}</span>
        </button>
      </form>
    </div>
  );
}
