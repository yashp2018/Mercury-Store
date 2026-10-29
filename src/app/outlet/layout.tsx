export const metadata = { title: { default: "Outlet", template: "%s · Outlet · Mercury Alliance" }, robots: { index: false } };

export default function OutletRoot({ children }: { children: React.ReactNode }) {
  return children;
}
