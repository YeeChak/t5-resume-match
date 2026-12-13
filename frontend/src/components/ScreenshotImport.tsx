import { useEffect, useRef, useState } from 'react';
import { Button } from './ui';
import Icon from './Icon';

export default function ScreenshotImport({
  subject,
  busy,
  onRecognize,
}: {
  subject: string;
  busy: boolean;
  onRecognize: (file: File) => Promise<unknown>;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const locked = busy || running;

  useEffect(() => {
    if (!selected) {
      setPreview('');
      return;
    }
    const url = URL.createObjectURL(selected);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [selected]);

  function choose(file?: File) {
    if (!file || locked) return;
    if (!/\.(png|jpe?g|webp)$/i.test(file.name) || !file.size || file.size > 10 * 1024 * 1024) {
      setError('请选择 PNG、JPEG 或 WEBP 图片，文件须非空且不超过 10 MB。');
      return;
    }
    setError('');
    setSelected(file);
  }

  return (
    <section
      aria-label={`${subject}截图导入`}
      style={{
        padding: '12px 14px',
        borderRadius: 12,
        background: 'var(--bg-paper)',
        border: '1px solid var(--border-hairline)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        choose(e.dataTransfer.files[0]);
      }}
    >
      <input
        ref={picker}
        type="file"
        hidden
        accept=".png,.jpg,.jpeg,.webp"
        aria-label={`选择${subject}截图`}
        disabled={locked}
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h3 style={{ fontSize: 13.5, fontWeight: 600 }}>从截图导入</h3>
          <p style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
            PNG / JPEG / WEBP · 最大 10 MB
          </p>
        </div>
        <Button
          size="sm"
          tone="secondary"
          disabled={locked}
          onClick={() => picker.current?.click()}
        >
          <Icon name="upload" />
          {selected ? '更换图片' : '选择图片'}
        </Button>
      </div>

      {error && (
        <p className="feedback err" role="alert" data-error="true">
          {error}
        </p>
      )}

      {selected && preview && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <img
            src={preview}
            alt={`${subject}截图预览`}
            style={{
              width: '100%',
              maxHeight: 180,
              objectFit: 'contain',
              borderRadius: 8,
              background: 'var(--bg-surface)',
            }}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <Button
              size="sm"
              tone="primary"
              disabled={locked}
              onClick={async () => {
                setRunning(true);
                setError('');
                try {
                  await onRecognize(selected);
                } catch (err) {
                  setError(err instanceof Error ? err.message : '截图识别未完成，请重试。');
                } finally {
                  setRunning(false);
                }
              }}
            >
              <Icon name="diagnosis" />
              {running ? '识别中…' : '识别截图'}
            </Button>
            <Button
              size="sm"
              tone="ghost"
              disabled={locked}
              onClick={() => {
                setSelected(null);
                setError('');
              }}
            >
              移除
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
