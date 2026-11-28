"use client";

import { Archive } from "lucide-react";
import { AlertDialog } from "radix-ui";
import { useFormStatus } from "react-dom";

function ConfirmClose() {
  const { pending } = useFormStatus();
  return (
    <button className="workspace-confirm-action" type="submit" disabled={pending}>
      {pending ? "Closing…" : "Confirm close"}
    </button>
  );
}

export function CloseJobDialog({ action }: { action: () => Promise<void> }) {
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger className="secondary">
        <Archive size={15} aria-hidden="true" /> Close job
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="workspace-confirm-overlay" />
        <AlertDialog.Content className="workspace-confirm-dialog">
          <AlertDialog.Title>Close this job?</AlertDialog.Title>
          <AlertDialog.Description>
            New screening will pause. You can still review candidates and reopen this job at any time.
          </AlertDialog.Description>
          <form action={action} className="actions">
            <AlertDialog.Cancel className="secondary">Cancel</AlertDialog.Cancel>
            <ConfirmClose />
          </form>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
