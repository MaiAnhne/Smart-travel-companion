export function Icon({ name, className = "icon" }) {
  return <svg className={className} aria-hidden="true"><use href={`#${name}`} /></svg>;
}

export function PhotoCredit({ photo, className }) {
  return <span className={className}>
    <a href={photo.original} target="_blank" rel="noreferrer">{photo.author}</a> ·{" "}
    <a href={photo.license_url} target="_blank" rel="noreferrer">{photo.license}</a>
    {photo.changes && <> · Đã đổi định dạng</>}
  </span>;
}

export function Landscape({ photo, eager = false }) {
  return <img key={photo.url} src={photo.url} alt={photo.alt} referrerPolicy="no-referrer"
    loading={eager ? "eager" : "lazy"} onError={(event) => { event.currentTarget.hidden = true; }} />;
}

export function GuestAction({ children, next }) {
  return <div className="section-empty"><Icon name="user" /><p>{children}</p>
    <a className="button button-primary" href={`/?panel=login&next=${encodeURIComponent(next)}`}>Về trang đăng nhập</a>
  </div>;
}
