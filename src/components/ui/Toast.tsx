import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";

export interface ToastItem {
  id: number;
  message: string;
  tone?: "success" | "info" | "error";
}

export function ToastStack({ items }: { items: ToastItem[] }) {
  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 pointer-events-none">
      <AnimatePresence>
        {items.map((item) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-xl border text-sm shadow-[var(--shadow-md)] backdrop-blur-md"
            style={{
              background: "var(--glass-bg)",
              borderColor:
                item.tone === "error"
                  ? "var(--rose)"
                  : item.tone === "success"
                  ? "var(--sage)"
                  : "var(--line-strong)",
              color: "var(--text)",
            }}
          >
            {item.tone === "error" ? (
              <AlertCircle className="w-4 h-4 shrink-0" style={{ color: "var(--rose)" }} />
            ) : item.tone === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: "var(--sage)" }} />
            ) : (
              <Info className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
            )}
            <span>{item.message}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
