import { useEffect, useRef, useState } from 'react';
import {
  Download,
  RotateCcw,
  Settings2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { sanitizeImportedSongs } from '../hooks/useSongStore';
import type { SiteProfile, Song } from '../types/song';

interface DataManagerModalProps {
  open: boolean;
  profile: SiteProfile;
  songCount: number;
  onClose: () => void;
  onExportJson: () => void;
  onImportSongs: (songs: Song[], mode: 'replace' | 'merge') => number;
  onUpdateProfile: (patch: Partial<SiteProfile>) => void;
  onResetDefaults: () => void;
  onClearAll: () => void;
  onToast: (text: string, kind?: 'info' | 'success' | 'error') => void;
}

export function DataManagerModal({
  open,
  profile,
  songCount,
  onClose,
  onExportJson,
  onImportSongs,
  onUpdateProfile,
  onResetDefaults,
  onClearAll,
  onToast,
}: DataManagerModalProps) {
  const [title, setTitle] = useState(profile.title);
  const [subtitle, setSubtitle] = useState(profile.subtitle);
  const [badgeText, setBadgeText] = useState(profile.badgeText);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTitle(profile.title);
    setSubtitle(profile.subtitle);
    setBadgeText(profile.badgeText);
    setConfirmClear(false);
    setConfirmReset(false);
  }, [open, profile]);

  if (!open) return null;

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const valid = sanitizeImportedSongs(parsed);
      if (valid.length === 0) {
        onToast('未在文件中找到有效的歌曲记录', 'error');
        return;
      }
      const affected = onImportSongs(valid, importMode);
      onToast(
        importMode === 'replace'
          ? `已覆盖导入 ${affected} 首歌曲`
          : `已合并导入 ${affected} 首新歌曲`,
        'success',
      );
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? `导入失败：${err.message}` : 'JSON 格式解析失败', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      title: title.trim() || '三理Mit3uri · 私藏歌单',
      subtitle: subtitle.trim() || '只收藏三理的B站歌切与翻唱 · 6 套专属主题随心切换',
      badgeText: badgeText.trim() || '三理Mit3uri 精选集',
    });
    onToast('歌单标题与简介已更新', 'success');
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6 bg-black/55 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="数据管理与设置"
        className="w-full max-w-xl max-h-[90vh] rounded-3xl bg-surface-elevated border border-line shadow-2xl flex flex-col overflow-hidden animate-fade-up"
      >
        <div className="px-5 sm:px-6 py-4 border-b border-line flex items-center justify-between">
          <h2 className="text-lg font-bold text-ink">数据管理与歌单设置</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-hover transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {/* Import / Export */}
          <div className="rounded-2xl bg-base/70 border border-line p-4 space-y-3">
            <div className="text-sm font-semibold text-ink">导入 / 导出歌单（JSON）</div>
            <p className="text-xs text-muted leading-relaxed">
              平时添加的歌曲会自动保存在当前浏览器里。想发布到网上给朋友看？点「导出 songs.json」，替换项目里的{' '}
              <code className="px-1 py-0.5 rounded bg-surface border border-line text-[11px] text-accent">
                src/data/defaultSongs.json
              </code>{' '}
              后再推送到 GitHub Pages / Cloudflare Pages / Vercel 即可。
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onExportJson();
                  onToast(`已导出 ${songCount} 首歌曲为 songs.json`, 'success');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-accent to-accent-2 text-accent-ink shadow-glow hover:opacity-95 transition-opacity"
              >
                <Download className="w-3.5 h-3.5" />
                <span>导出 songs.json</span>
              </button>

              <div className="inline-flex rounded-xl border border-line bg-surface p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setImportMode('merge')}
                  className={`px-2.5 py-1 rounded-lg transition-colors ${
                    importMode === 'merge' ? 'bg-accent-soft text-accent font-medium' : 'text-muted'
                  }`}
                >
                  合并去重
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('replace')}
                  className={`px-2.5 py-1 rounded-lg transition-colors ${
                    importMode === 'replace' ? 'bg-accent-soft text-accent font-medium' : 'text-muted'
                  }`}
                >
                  完全覆盖
                </button>
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-surface border border-line text-ink hover:bg-surface-hover transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>导入 JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={handleFileImport}
              />
            </div>
          </div>

          {/* Site Profile */}
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl bg-base/70 border border-line p-4 space-y-3"
          >
            <div className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Settings2 className="w-4 h-4 text-accent" />
              <span>歌单信息设置</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-ink">站点标题</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 rounded-xl bg-surface border border-line text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-ink">顶部徽章文字</span>
                <input
                  type="text"
                  value={badgeText}
                  onChange={(e) => setBadgeText(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 rounded-xl bg-surface border border-line text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-xs font-medium text-ink">副标题 / 简介</span>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="mt-1 w-full px-3 py-1.5 rounded-xl bg-surface border border-line text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-xl text-xs font-medium bg-surface border border-line text-ink hover:border-accent/40 hover:text-accent transition-colors"
              >
                保存站点信息
              </button>
            </div>
          </form>

          {/* Reset / Clear */}
          <div className="rounded-2xl bg-base/70 border border-line p-4 space-y-3">
            <div className="text-sm font-semibold text-ink">示例数据管理</div>
            <div className="flex flex-wrap items-center gap-2.5">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-surface border border-line text-ink hover:bg-surface-hover transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>恢复示例歌单</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onResetDefaults();
                      setConfirmReset(false);
                      onToast('已恢复为默认示例歌单', 'success');
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium bg-accent text-accent-ink"
                  >
                    确认恢复
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2.5 py-1.5 rounded-xl text-xs text-muted bg-surface border border-line"
                  >
                    取消
                  </button>
                </div>
              )}

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-danger/10 border border-danger/30 text-danger hover:bg-danger hover:text-white transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>清空全部歌曲</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAll();
                      setConfirmClear(false);
                      onToast('已清空全部歌曲', 'info');
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium bg-danger text-white"
                  >
                    确认清空
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2.5 py-1.5 rounded-xl text-xs text-muted bg-surface border border-line"
                  >
                    取消
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
