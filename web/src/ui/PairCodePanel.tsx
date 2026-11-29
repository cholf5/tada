import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { useI18n } from '../hooks/useI18n';
import { buildPairLink } from '../lib/pairLink';
import { ApiError, UnauthorizedError, createPairingCode } from '../sync/api';

/**
 * 「添加新设备」：调用中继生成一次性配对码，展示二维码与配对链接。
 *
 * 收起时只有一行按钮；展开后立刻生成一码（10 分钟有效），可复制链接或
 * 重新生成。信任模型沿用单租户边界：已配对的设备都属于同一个人。
 */
export function PairCodePanel({ token }: { token: string }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mint = async () => {
    setBusy(true);
    setError(null);
    try {
      const issued = await createPairingCode(token);
      setCode(issued.code);
      setExpiresAt(issued.expiresAt);
      setCopied(false);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        setError(t('pairing.mintUnauthorized'));
      } else if (err instanceof ApiError) {
        setError(
          err.status === 0 ? err.message : t('pairing.httpError', { status: err.status }),
        );
      } else {
        setError(t('pairing.mintFailed'));
      }
    } finally {
      setBusy(false);
    }
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    setError(null);
    // 展开时才生成：码 10 分钟过期，提前生成会白白浪费有效期
    if (next && code === null) void mint();
  };

  const copyLink = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(buildPairLink(code));
      setCopied(true);
    } catch {
      setError(t('pairing.copyFailed'));
    }
  };

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  if (!open) {
    return (
      <div className="setting-row">
        <div>
          <div className="setting-label">{t('settings.addDevice')}</div>
          <div className="setting-hint">{t('settings.addDeviceHint')}</div>
        </div>
        <div className="setting-control">
          <button type="button" className="btn" disabled={busy} onClick={toggle}>
            {t('pairing.mint')}
          </button>
        </div>
      </div>
    );
  }

  const link = code ? buildPairLink(code) : '';
  const expiresTime = expiresAt
    ? new Date(expiresAt).toLocaleTimeString(lang === 'zh' ? 'zh-CN' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="setting-row is-stacked pair-code-panel">
      <div className="pair-code-body">
        {code ? (
          <QRCodeSVG
            value={link}
            size={160}
            bgColor="#ffffff"
            fgColor="#111111"
            aria-label={t('pairing.qrAlt')}
            role="img"
          />
        ) : (
          <span className="setting-hint">{t('pairing.minting')}</span>
        )}

        {code ? (
          <div className="pair-code-info">
            <div className="pair-code-link-row">
              <input
                readOnly
                value={link}
                aria-label={t('pairing.link')}
                spellCheck={false}
                onFocus={(event) => event.currentTarget.select()}
              />
              <button type="button" className="btn" onClick={() => void copyLink()}>
                {copied ? t('pairing.linkCopied') : t('pairing.copyLink')}
              </button>
            </div>
            <div className="setting-hint">
              {t('pairing.qrExpires', { time: expiresTime ?? '' })}
            </div>
          </div>
        ) : null}

        {error ? <div className="form-error">{error}</div> : null}

        <div className="pair-code-actions">
          <button type="button" className="btn" disabled={busy} onClick={() => void mint()}>
            {busy ? t('pairing.minting') : t('pairing.regenerate')}
          </button>
          <button type="button" className="link-btn" onClick={() => setOpen(false)}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  );
}
