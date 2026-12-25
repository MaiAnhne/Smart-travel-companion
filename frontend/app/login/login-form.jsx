"use client";

import { useRef, useState } from "react";
import { request, tokenKey } from "../travel-client";

const glyphs = {
  compass: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm4-13-2 6-6 2 2-6 6-2Z",
  person: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2",
  email: "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm-1 2 9 6 9-6",
  lock: "M7 10V8a5 5 0 0 1 10 0v2M5 10h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z",
  eye: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Zm12.5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  eyeOff: "m3 3 18 18M10 6.2a11 11 0 0 1 2-.2c6.5 0 10 6 10 6a15 15 0 0 1-3 3.5m-2.5 1.7A10.6 10.6 0 0 1 12 18c-6.5 0-10-6-10-6a16 16 0 0 1 4.4-4.5",
  arrow: "M5 12h14m-6-6 6 6-6 6",
};

function LoginIcon({ name }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={glyphs[name]} /></svg>;
}

export default function LoginForm({ next, onSuccess, onGuest }) {
  const [signingUp, setSigningUp] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const password = useRef(null);
  const title = signingUp ? "Đăng ký" : "Đăng nhập";



  function changeMode(mode) {
    setSigningUp(mode);
    setError("");
    setNotice("");
    setShowPassword(false);
    password.current.value = "";
  }

  async function submit(event) {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      const session = await request(signingUp ? "/auth/signup" : "/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      if (signingUp) {
        sessionStorage.removeItem(tokenKey);
        changeMode(false);
        setEmail(session.email || email.trim());
        setNotice("Tạo tài khoản thành công. Hãy nhập mật khẩu để đăng nhập.");
        return;
      }
      sessionStorage.setItem(tokenKey, session.access_token);
      onSuccess(next);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <main className="login-page">
    <section className="login-panel" aria-labelledby="login-title">
      <div className="login-landscape">
        <img src="/dashboard/assets/photos/ha-long.webp" alt="Các đảo đá vôi ở Vịnh Hạ Long" width={900} height={600} />
        <a href="/" className="login-brand" aria-label="Smart Travel, về trang chủ">
          <LoginIcon name="compass" />Smart Travel
        </a>
        <div className="login-photo-caption">
          <span>Vịnh Hạ Long</span>
          <small><a href="https://commons.wikimedia.org/wiki/File:Ha_Long_Bay,_Vietnam,_Rock_formations.jpg" target="_blank" rel="noreferrer">Vyacheslav Argenberg</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> · Đã đổi định dạng</small>
        </div>
      </div>
      <div className="login-content">
        <header className="login-heading">
          <h1 id="login-title">{title}</h1>
          <p>{signingUp ? "Tạo tài khoản để lưu chuyến đi và lập lịch trình của riêng bạn." : "Mở lại chuyến đi và tiếp tục lên lịch trình của bạn."}</p>
        </header>
        {notice && <p className="login-notice" role="status">{notice}</p>}
        <form onSubmit={submit}>
          {signingUp && <label className="login-field"><LoginIcon name="person" /><span>Họ và tên</span>
            <input name="full_name" placeholder="Họ và tên" autoComplete="name" minLength={2} maxLength={100} required />
          </label>}
          <label className="login-field"><LoginIcon name="email" /><span>Email</span>
            <input name="email" type="email" placeholder="Email của bạn" autoComplete="username" maxLength={254}
              value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <div className="login-field">
            <LoginIcon name="lock" />
            <label htmlFor="login-password">Mật khẩu</label>
            <input id="login-password" ref={password} name="password" type={showPassword ? "text" : "password"}
              placeholder={signingUp ? "Mật khẩu (ít nhất 6 ký tự)" : "Mật khẩu"} minLength={signingUp ? 6 : 1}
              maxLength={72} autoComplete={signingUp ? "new-password" : "current-password"} required />
            <button type="button" className="login-password-toggle" aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              onClick={() => setShowPassword(!showPassword)}>
              <LoginIcon name={showPassword ? "eyeOff" : "eye"} />
            </button>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="button button-primary login-submit" disabled={busy}>
            {busy ? "Đang xử lý…" : title}<LoginIcon name="arrow" />
          </button>
        </form>
        <p className="login-switch">
          {signingUp ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}
          <button type="button" className="text-button" disabled={busy} onClick={() => changeMode(!signingUp)}>
            {signingUp ? "Đăng nhập" : "Đăng ký"}
          </button>
        </p>
        {onGuest && <button type="button" className="guest-entry" disabled={busy} onClick={onGuest}>Tiếp tục với tư cách khách</button>}
      </div>
    </section>
  </main>;
}
