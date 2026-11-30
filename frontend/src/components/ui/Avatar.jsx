import { assetUrl } from '../../services/api';
// Photo ho to photo, nahi to naam ke initials
export default function Avatar({ name = '', src, size = 40 }) {
  const style = { width: size, height: size, fontSize: size / 2.6 };
  if (src) return <img src={assetUrl(src)} alt={name} className="avatar" style={style} />;
  const initials = name.replace(/^Dr\.?\s*/i, '').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return <div className="avatar avatar-initials" style={style} aria-label={name}>{initials}</div>;
}
