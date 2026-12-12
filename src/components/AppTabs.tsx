import { ArrowLeftRight, ImagePlus, Files, ScanLine } from "lucide-react";
export const tabs = [
  { id: "convert", label: "変換", icon: ArrowLeftRight },
  { id: "edit", label: "画像編集", icon: ImagePlus },
  { id: "pdf", label: "PDF編集", icon: Files },
  { id: "scan", label: "スキャン", icon: ScanLine },
] as const;
export type AppTab = (typeof tabs)[number]["id"];
export default function AppTabs({
  activeTab,
  onChange,
}: {
  activeTab: AppTab;
  onChange: (id: AppTab) => void;
}) {
  return (
    <nav aria-label="機能">
      {tabs.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          data-drop={id}
          aria-current={activeTab === id ? "page" : undefined}
          onClick={() => onChange(id)}
        >
          <Icon size={19} />
          {label}
        </button>
      ))}
    </nav>
  );
}
