import React, { useMemo, useRef, useState } from 'react';
import { Camera, Images, Trash2, X, Upload } from 'lucide-react';
import { formatDateDot, toLocalDateString } from '../../utils/dateUtils.js';

export default function AlbumTab({
  activeBaby,
  albums = [],
  isFirebaseMode,
  onUploadPhoto,
  onDeletePhoto,
}) {
  const [date, setDate] = useState(toLocalDateString());
  const [caption, setCaption] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [lightbox, setLightbox] = useState(null);
  const fileInputRef = useRef(null);

  const groupedByDate = useMemo(() => {
    const sorted = albums
      .slice()
      .sort(
        (a, b) =>
          (b.date || '').localeCompare(a.date || '') ||
          (b.createdAt || '').localeCompare(a.createdAt || '')
      );
    const map = new Map();
    for (const item of sorted) {
      const key = item.date || toLocalDateString();
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
    return Array.from(map.entries());
  }, [albums]);

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('이미지 파일만 업로드할 수 있어요.');
      return;
    }
    setError('');
    setSelectedFile(file);
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
  };

  const clearSelection = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('먼저 사진을 선택해 주세요.');
      return;
    }
    setError('');
    setUploading(true);
    try {
      await onUploadPhoto({
        file: selectedFile,
        date: date || toLocalDateString(),
        caption: caption.trim(),
        babyId: activeBaby?.id,
      });
      setCaption('');
      clearSelection();
    } catch (err) {
      setError(err?.message || '사진 업로드에 실패했어요.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Upload Card */}
      <section className="bg-white dark:bg-[#241F1D] rounded-3xl p-5 shadow-sm border border-peach-100/80 dark:border-[#3A312E]">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-xl bg-lavender-50 dark:bg-[#2A243A] text-lavender-600 dark:text-lavender-400 flex items-center justify-center">
              <Camera className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-ink-900 dark:text-[#F5ECE7]">
                추억 앨범
              </h2>
              <p className="text-[10px] text-ink-400 dark:text-[#8E7F79]">
                {isFirebaseMode
                  ? '무료 클라우드(Firestore)에 자동 압축 저장되어 가족끼리 실시간 공유돼요'
                  : '로컬 모드에서는 기기 브라우저에 저장돼요'}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-lavender-600 dark:text-lavender-400">
            {albums.length}장
          </span>
        </div>

        <form onSubmit={handleUploadSubmit} className="space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFilePick}
            className="hidden"
          />

          {previewUrl ? (
            <div className="relative rounded-2xl overflow-hidden bg-cream dark:bg-[#1C1817]">
              <img
                src={previewUrl}
                alt="업로드 미리보기"
                className="w-full max-h-60 object-cover"
              />
              <button
                type="button"
                onClick={clearSelection}
                className="absolute top-2 right-2 w-8 h-8 rounded-full bg-ink-900/60 text-white flex items-center justify-center"
                aria-label="선택 취소"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-6 rounded-2xl border-2 border-dashed border-lavender-200 dark:border-[#493E63] bg-lavender-50/40 dark:bg-[#221D2E] text-lavender-600 dark:text-lavender-400 flex flex-col items-center gap-1.5 active:scale-[0.99] transition"
            >
              <Upload className="w-6 h-6" />
              <span className="text-xs font-bold">사진 선택하기</span>
            </button>
          )}

          <div className="grid grid-cols-1 gap-2">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3 py-2 text-xs text-ink-900 dark:text-[#F5ECE7]"
            />
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="짧은 메모 (예: 오늘 웃는 모습이 너무 예뻐요)"
              className="w-full rounded-xl border border-peach-100 dark:border-[#3D3330] bg-cream dark:bg-[#1C1817] px-3.5 py-2.5 text-sm text-ink-900 dark:text-[#F5ECE7]"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={uploading || !selectedFile}
            className="w-full py-3 rounded-2xl bg-lavender-400 hover:bg-lavender-600 text-white text-sm font-bold shadow-sm transition disabled:opacity-50"
          >
            {uploading ? '사진 올리는 중...' : '앨범에 추억 남기기'}
          </button>
        </form>
      </section>

      {/* Date-grouped Timeline Gallery */}
      {groupedByDate.length === 0 ? (
        <div className="bg-white dark:bg-[#241F1D] rounded-3xl p-8 text-center border border-dashed border-peach-100 dark:border-[#3D3330]">
          <Images className="w-8 h-8 text-ink-400/60 mx-auto mb-2" />
          <p className="text-xs text-ink-400 dark:text-[#8E7F79]">
            아직 등록된 추억 사진이 없어요.<br />
            첫 번째 사진을 올려 가족과 함께 간직해 보세요!
          </p>
        </div>
      ) : (
        groupedByDate.map(([dateKey, photos]) => (
          <section key={dateKey} className="space-y-2">
            <h3 className="px-1.5 text-xs font-bold text-ink-600 dark:text-[#C9BBB4]">
              {formatDateDot(dateKey)}
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              {photos.map((photo) => (
                <div
                  key={photo.id}
                  className="bg-white dark:bg-[#241F1D] rounded-2xl overflow-hidden border border-peach-100/80 dark:border-[#3A312E] shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => setLightbox(photo)}
                    className="block w-full aspect-square bg-cream dark:bg-[#1C1817] overflow-hidden"
                  >
                    <img
                      src={photo.imageUrl}
                      alt={photo.caption || '추억 사진'}
                      className="w-full h-full object-cover hover:scale-105 transition duration-300"
                    />
                  </button>
                  <div className="p-2.5 flex items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      {photo.caption && (
                        <p className="text-xs font-medium text-ink-900 dark:text-[#F5ECE7] truncate">
                          {photo.caption}
                        </p>
                      )}
                      <p className="text-[10px] text-ink-400 dark:text-[#8E7F79]">
                        {photo.author}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('이 사진을 삭제할까요?')) {
                          onDeletePhoto(photo);
                        }
                      }}
                      className="p-1 rounded-lg text-ink-400 hover:text-rose-500"
                      aria-label="사진 삭제"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))
      )}

      {/* Lightbox Modal */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightbox.imageUrl}
            alt={lightbox.caption || '추억 사진'}
            className="max-w-full max-h-[75vh] rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          <div className="mt-4 text-center text-white" onClick={(e) => e.stopPropagation()}>
            <p className="text-sm font-bold">{lightbox.caption || '소중한 추억'}</p>
            <p className="text-xs text-white/70 mt-1">
              {formatDateDot(lightbox.date)} · {lightbox.author}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
