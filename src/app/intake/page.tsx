import type { Metadata } from "next";
import { IntakeForm } from "@/components/intake/intake-form";

export const metadata: Metadata = {
  title: "Product ticket intake",
  description: "Submit a product request without signing in.",
};

export default function IntakePage() {
  return (
    <div className="min-h-full flex-1 bg-[var(--surface)]">
      <IntakeForm />
    </div>
  );
}
