import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Film,
  Pin,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { BiliCut, Language, Song } from '../types/song';
import { LANGUAGES } from '../types/song';
import { parseBiliInput } from '../utils/bili';

interface SongFormModalProps {
  open: boolean;
  editingSong: Song | null;
  existingTags: string[];
  onClose: () => void;
  onSave: (
    data: Omit<Song, 'id' | 'addedAt'>,
    editingId: string | null,
  ) => void;
}

export function SongFormModal({
  open,
  editingSong,
  existingTags,
  onClose,
  onSave,
}: SongFormModalProps) {
  const [title, setTitle] = useState('');
  const [translatedTitle, setTranslatedTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [coverArtist, setCoverArtist] = useState('');
  const [language, setLanguage] = useState<Language>('华语');
  const [rating, setRating] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [pinned, setPinned] = useState(false);
  const [note, setNote] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [bvids, setBvids] = useState<BiliCut[]>([]);

  // Cut builder fields
  const [cutRawInput, setCutRawInput] = useState('');
  const [cutLabel, setCutLabel] = useState('');
  const [cutPage, setCutPage] = useState('');
  const [cutError, setCutError] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingSong) {
      setTitle(editingSong.title);
      setTranslatedTitle(editingSong.translatedTitle ?? '');
      setArtist(editingSong.artist);
      setCoverArtist(editingSong.coverArtist ?? '');
      setLanguage(editingSong.language);
      setRating(editingSong.rating);
      setPinned(Boolean(editingSong.pinned));
      setNote(editingSong.note ?? '');
      setTags(editingSong.tags);
      setBvids(editingSong.bvids);
    } else {
      setTitle('');
      setTranslatedTitle('');
      setArtist('');
      setCoverArtist('三理Mit3uri');
      setLanguage('华语');
      setRating(5);
      setPinned(false);
      setNote('');
      setTags([]);
      setBvids([]);
    }
    setTagInput('');
    setCutRawInput('');
    setCutLabel('');
    setCutPage('');
    setCutError('');
    setFormError('');
  }, [open, editingSong]);

  if (!open) return null;

  const addTag = (raw: string) => {
    const cleaned = raw
      .split(/[,，\s]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (cleaned.length === 0) return;
    setTags((prev) => Array.from(new Set([...prev, ...cleaned])));
    setTagInput('');
  };

  const handleAddCut = () => {
    const parsed = parseBiliInput(cutRawInput);
    if (!parsed) {
      setCutError('请输入有效的 B站视频链接或 BV 号（例如 BV1hHTuzyEge）');
      return;
    }
    const manualPage = Number.parseInt(cutPage, 10);
    const finalPage =
      Number.isFinite(manualPage) && manualPage > 1 ? manualPage : parsed.page;

    const newCut: BiliCut = {
      bvid: parsed.bvid,
      ...(finalPage ? { page: finalPage } : {}),
      ...(cutLabel.trim() ? { label: cutLabel.trim() } : {}),
    };
    setBvids((prev) => [...prev, newCut]);
    setCutRawInput('');
    setCutLabel('');
    setCutPage('');
    setCutError('');
  };

  const moveCut = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= bvids.length) return;
    setBvids((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('请填写歌名');
      return;
    }
    if (!artist.trim()) {
      setFormError('请填写原唱歌手');
      return;
    }

    // If user typed a valid BV号 into the cut input without clicking "添加", auto-append it
    let finalBvids = [...bvids];
    if (cutRawInput.trim()) {
      const parsed = parseBiliInput(cutRawInput);
      if (!parsed) {
        setCutError('当前输入的 B站链接/BV 号格式不正确，请修正或清空后再保存');
        return;
      }
      const manualPage = Number.parseInt(cutPage, 10);
      const finalPage =
        Number.isFinite(manualPage) && manualPage > 1 ? manualPage : parsed.page;
      finalBvids.push({
        bvid: parsed.bvid,
        ...(finalPage ? { page: finalPage } : {}),
        ...(cutLabel.trim() ? { label: cutLabel.trim() } : {}),
      });
    }

    // If user left text in tag input, add it too
    const finalTags = tagInput.trim()
      ? Array.from(
          new Set([
            ...tags,
            ...tagInput
              .split(/[,，\s]+/)
              .map((t) => t.trim())
              .filter(Boolean),
          ]),
        )
      : tags;

    onSave(
      {
        title: title.trim(),
        ...(translatedTitle.trim() ? { translatedTitle: translatedTitle.trim() } : {}),
        artist: artist.trim(),
        ...(coverArtist.trim() ? { coverArtist: coverArtist.trim() } : {}),
        language,
        tags: finalTags,
        rating,
        ...(note.trim() ? { note: note.trim() } : {}),
        bvids: finalBvids,
        pinned,
      },
      editingSong?.id ?? null,
    );
    onClose();
  };

  const suggestedTags = existingTags.filter((t) => !tags.includes(t)).slice(0, 10);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6 bg-black/55 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label={editingSong ? '编辑歌曲' : '添加歌曲'}
        className="w-full max-w-2xl max-h-[90vh] rounded-3xl bg-surface-elevated border border-line shadow-2xl flex flex-col overflow-hidden animate-fade-up"
      >
        <div className="px-5 sm:px-6 py-4 border-b border-line flex items-center justify-between">
          <h2 className="text-lg font-bold text-ink">
            {editingSong ? '编辑歌曲' : '添加喜欢的歌曲'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-hover transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-4">
          {formError && (
            <div className="rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs px-3 py-2">
              {formError}
            </div>
          )}

          {/* Basic info grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="text-xs font-medium text-ink">
                歌名 <span className="text-danger">*</span>
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setFormError('');
                }}
                placeholder="如：南风过隙 / Ditto"
                className="mt-1 w-full px-3 py-2 rounded-xl bg-base border border-line text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink">译名 / 别名（可选）</span>
              <input
                type="text"
                value={translatedTitle}
                onChange={(e) => setTranslatedTitle(e.target.value)}
                placeholder="外语歌可填中文译名"
                className="mt-1 w-full px-3 py-2 rounded-xl bg-base border border-line text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink">
                原唱歌手 <span className="text-danger">*</span>
              </span>
              <input
                type="text"
                value={artist}
                onChange={(e) => {
                  setArtist(e.target.value);
                  setFormError('');
                }}
                placeholder="如：夏日入侵企画"
                className="mt-1 w-full px-3 py-2 rounded-xl bg-base border border-line text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink">翻唱者 / UP 主（可选）</span>
              <input
                type="text"
                value={coverArtist}
                onChange={(e) => setCoverArtist(e.target.value)}
                placeholder="如：三理Mit3uri"
                className="mt-1 w-full px-3 py-2 rounded-xl bg-base border border-line text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </label>
          </div>

          {/* Language, Rating, Pin */}
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="flex items-center gap-2">
              <span className="text-xs font-medium text-ink">语种</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
                className="px-3 py-1.5 rounded-xl bg-base border border-line text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-ink mr-1">喜爱度</span>
              {([1, 2, 3, 4, 5] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  aria-label={`评分为 ${n} 星`}
                  className="p-0.5 hover:scale-110 transition-transform"
                >
                  <Star
                    className={`w-5 h-5 ${n <= rating ? 'text-star fill-star' : 'text-line'}`}
                  />
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPinned((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                pinned
                  ? 'bg-accent-soft border-accent/40 text-accent'
                  : 'bg-base border-line text-muted hover:text-ink'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
              <span>{pinned ? '已置顶' : '置顶这首歌'}</span>
            </button>
          </div>

          {/* Tags */}
          <div>
            <span className="text-xs font-medium text-ink">自定义标签</span>
            <div className="mt-1.5 flex gap-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addTag(tagInput);
                  }
                }}
                placeholder="输入标签后按回车（支持逗号分隔）"
                className="flex-1 px-3 py-1.5 rounded-xl bg-base border border-line text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
              <button
                type="button"
                onClick={() => addTag(tagInput)}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-surface hover:bg-surface-hover border border-line text-ink"
              >
                添加标签
              </button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-accent-soft text-accent border border-accent/25"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                      aria-label={`移除标签 ${tag}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            {suggestedTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                <span className="text-[11px] text-muted">快速选择：</span>
                {suggestedTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setTags((prev) => [...prev, tag])}
                    className="text-[11px] px-2 py-0.5 rounded-full bg-base border border-line text-muted hover:text-ink hover:border-accent/40 transition-colors"
                  >
                    + {tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Note */}
          <label className="block">
            <span className="text-xs font-medium text-ink">个人推荐语 / 听歌心情备注</span>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="记录为什么喜欢这首歌、适合什么时间听..."
              className="mt-1 w-full px-3 py-2 rounded-xl bg-base border border-line text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/40 resize-none"
            />
          </label>

          {/* Bilibili Cuts Editor */}
          <div className="rounded-2xl bg-base/70 border border-line p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Film className="w-4 h-4 text-sky-500" />
              <span>B站歌切 / 翻唱视频列表（可添加多个版本）</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={cutRawInput}
                onChange={(e) => {
                  setCutRawInput(e.target.value);
                  setCutError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCut();
                  }
                }}
                placeholder="粘贴 B站链接或 BV 号（如 https://www.bilibili.com/video/BV1...）"
                className="sm:col-span-7 px-3 py-1.5 rounded-xl bg-surface border border-line text-xs text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
              <input
                type="text"
                value={cutLabel}
                onChange={(e) => setCutLabel(e.target.value)}
                placeholder="版本名（如晚台版）"
                className="sm:col-span-3 px-3 py-1.5 rounded-xl bg-surface border border-line text-xs text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
              <input
                type="number"
                min={1}
                value={cutPage}
                onChange={(e) => setCutPage(e.target.value)}
                placeholder="分P"
                className="sm:col-span-2 px-2.5 py-1.5 rounded-xl bg-surface border border-line text-xs text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-danger">{cutError}</span>
              <button
                type="button"
                onClick={handleAddCut}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-sky-500/15 text-sky-500 hover:bg-sky-500 hover:text-white border border-sky-500/30 transition-colors shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>添加这个歌切</span>
              </button>
            </div>

            {bvids.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {bvids.map((cut, idx) => (
                  <div
                    key={`${cut.bvid}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface border border-line text-xs"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="text-[11px] font-mono text-muted">#{idx + 1}</span>
                      <span className="font-medium text-ink truncate">
                        {cut.label || `版本 ${idx + 1}`}
                      </span>
                      <span className="font-mono text-sky-500">{cut.bvid}</span>
                      {cut.page && cut.page > 1 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent-soft text-accent">
                          P{cut.page}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveCut(idx, -1)}
                        className="p-1 rounded text-muted hover:text-ink disabled:opacity-30"
                        aria-label="上移"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === bvids.length - 1}
                        onClick={() => moveCut(idx, 1)}
                        className="p-1 rounded text-muted hover:text-ink disabled:opacity-30"
                        aria-label="下移"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setBvids((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 rounded text-muted hover:text-danger"
                        aria-label="删除此版本"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Submit Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-line">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-surface hover:bg-surface-hover border border-line text-ink transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-gradient-to-r from-accent to-accent-2 text-accent-ink shadow-glow hover:opacity-95 transition-opacity"
            >
              {editingSong ? '保存修改' : '添加到歌单'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
