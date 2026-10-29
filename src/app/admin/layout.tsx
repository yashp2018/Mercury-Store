export const metadata = { title: { default: "Admin", template: "%s · Admin · Mercury Alliance" }, robots: { index: false } };

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return children;
}
