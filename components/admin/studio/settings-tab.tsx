"use client";

import { isEmail } from "@/lib/format";
import { DEFAULT_STUDIO_CONFIG, type StudioPolicy } from "@/lib/studio/config";
import { ConfigForm } from "@/components/admin/studio/config-form";
import { smallButton, TextArea, TextInput, type StudioTabProps } from "@/components/admin/studio/studio-admin-ui";

const POLICIES: Array<{ key: keyof StudioPolicy; label: string }> = [
  { key: "deposit", label: "Deposit policy" },
  { key: "balance", label: "Balance policy" },
  { key: "retention", label: "File retention policy" },
];

export function SettingsTab({ config, canEdit, saveConfig }: StudioTabProps) {
  return (
    <div className="space-y-5">
      {canEdit("policy") && config.policy ? (
        <ConfigForm
          title="Policy text"
          description="Shown on the booking pages and in client emails. This does not change the signed service agreement, so publish a new agreement version when the terms change."
          label="Save policies"
          saved={config.policy}
          clean={(v) => {
            const next = { deposit: v.deposit.trim(), balance: v.balance.trim(), retention: v.retention.trim() };
            for (const p of POLICIES) if (!next[p.key]) throw new Error(`${p.label} cannot be empty.`);
            return next;
          }}
          save={(policy) => saveConfig({ policy })}
        >
          {(v, set) => (
            <>
              {POLICIES.map((p) => (
                <TextArea key={p.key} label={p.label} required maxLength={600} value={v[p.key]} onChange={(text) => set((prev) => ({ ...prev, [p.key]: text }))} />
              ))}
              <button type="button" className={smallButton} onClick={() => set(() => DEFAULT_STUDIO_CONFIG.policy)}>
                Restore default wording
              </button>
            </>
          )}
        </ConfigForm>
      ) : null}

      {canEdit("ownerNotifyEmail") ? (
        <ConfigForm
          title="Owner notifications"
          description="Only the owner can see or change this."
          label="Save notification email"
          saved={config.ownerNotifyEmail ?? ""}
          clean={(v) => {
            const email = v.trim();
            if (email && !isEmail(email)) throw new Error("Enter a valid email address.");
            return email;
          }}
          save={(ownerNotifyEmail) => saveConfig({ ownerNotifyEmail })}
        >
          {(v, set) => (
            <TextInput
              className="max-w-xl"
              label="Owner notification email"
              type="email"
              maxLength={200}
              placeholder="Default owner inbox"
              hint="Receives booking, payment, file, and revision alerts. Leave blank to use the default owner inbox."
              value={v}
              onChange={(email) => set(() => email)}
            />
          )}
        </ConfigForm>
      ) : null}
    </div>
  );
}
