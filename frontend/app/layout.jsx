import "./site.css";

export const metadata = {
  title: "Smart Travel Companion",
  description: "Khám phá Việt Nam và lập lịch trình cá nhân.",
};

export default function RootLayout({ children }) {
  return <html lang="vi"><body>{children}</body></html>;
}
