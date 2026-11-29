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
    // 展开时才生成：码 10 分钟过期，提前生成会白白浪费有效期；
    // 上次的码已过期就重新铸一枚，别把扫不开的死码留在面板上
    const expired = expiresAt !== null && Date.parse(expiresAt) <= Date.now();
    if (next && (code === null || expired)) void mint();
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
  const locale = lang === 'zh' ? 'zh-CN' : 'en-US';
  const expiry = expiresAt ? new Date(expiresAt) : null;
  // 跨天只显示 HH:MM 会歧义（23:55 铸码 → 「有效期至 00:05」看不出是第二天）
  const expiresTime = expiry
    ? expiry.toDateString() === new Date().toDateString()
      ? expiry.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
      : new Intl.DateTimeFormat(locale, {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }).format(expiry)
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
