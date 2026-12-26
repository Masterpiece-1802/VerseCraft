import { useState } from "react";
import { Eye, Feather, SlidersHorizontal } from "lucide-react";
import type { DraftVerse, EntitlementSummary, ThemeId, VerseRecord } from "@shared/types";
import { LeftPanel } from "@/components/studio/LeftPanel";
import { LiveCanvasStage } from "@/components/studio/LiveCanvasStage";
import { RightPanel } from "@/components/studio/RightPanel";

interface StudioPageProps {
  draft: DraftVerse;
  entitlement?: EntitlementSummary | null;
  onUpdate: (patch: Partial<DraftVerse>) => void;
  onUpdateDesign: (patch: Partial<DraftVerse["design"]>) => void;
  onApplyTheme: (theme: ThemeId) => void;
  onSaveLocal: () => void;
  onPublished: (verse: VerseRecord) => void;
  onEntitled: (ent: EntitlementSummary) => void;
  onCreditsUpdated?: (creditsLeft: number) => void;
  onRequestUpgrade: (reason: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  toast: (msg: string, tone?: "success" | "info" | "error") => void;
  autoSaveLabel: string;
}

export function StudioPage(props: StudioPageProps) {
  const [mobilePane, setMobilePane] = useState<"write" | "preview" | "design">("write");

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      {/* Mobile-only pane switcher */}
      <div className="lg:hidden flex items-center gap-1 px-3 py-2 border-b" style={{ borderColor: "var(--line)" }}>
        {(
          [
            { id: "write", label: "Write", icon: Feather },
            { id: "preview", label: "Canvas", icon: Eye },
            { id: "design", label: "Design", icon: SlidersHorizontal },
          ] as const
        ).map((m) => {
          const Icon = m.icon;
          const active = mobilePane === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMobilePane(m.id)}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium cursor-pointer"
              style={{
                background: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              {m.label}
            </button>
          );
        })}
      </div>

      {/* 3-Zone Atelier Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[336px_minmax(0,1fr)_328px] min-h-0 overflow-hidden">
        <aside
          className={`${mobilePane === "write" ? "flex" : "hidden"} lg:flex flex-col border-r min-h-0 overflow-hidden`}
          style={{ background: "var(--bg-elevated)", borderColor: "var(--line)" }}
        >
          <LeftPanel
            draft={props.draft}
            onUpdate={props.onUpdate}
            onUpdateDesign={props.onUpdateDesign}
            onApplyTheme={props.onApplyTheme}
            onSaveLocal={props.onSaveLocal}
            onCreditsUpdated={props.onCreditsUpdated}
            onRequestUpgrade={props.onRequestUpgrade}
            toast={props.toast}
            autoSaveLabel={props.autoSaveLabel}
          />
        </aside>

        <section
          className={`${mobilePane === "preview" ? "flex" : "hidden"} lg:flex flex-col min-h-0 h-full overflow-hidden items-center justify-center atelier-bg`}
        >
          <LiveCanvasStage
            draft={props.draft}
            onChangeDesign={props.onUpdateDesign}
            canUndo={props.canUndo}
            canRedo={props.canRedo}
            onUndo={props.onUndo}
            onRedo={props.onRedo}
            canCustomizeWatermark={Boolean(props.entitlement?.hasWatermarkUnlock)}
          />
        </section>

        <aside
          className={`${mobilePane === "design" ? "flex" : "hidden"} lg:flex flex-col border-l min-h-0 overflow-hidden`}
          style={{ background: "var(--bg-elevated)", borderColor: "var(--line)" }}
        >
          <RightPanel
            draft={props.draft}
            entitlement={props.entitlement}
            onUpdate={props.onUpdate}
            onUpdateDesign={props.onUpdateDesign}
            onPublished={props.onPublished}
            onEntitled={props.onEntitled}
            onCreditsUpdated={props.onCreditsUpdated}
            onRequestUpgrade={props.onRequestUpgrade}
            toast={props.toast}
          />
        </aside>
      </div>
    </div>
  );
}
