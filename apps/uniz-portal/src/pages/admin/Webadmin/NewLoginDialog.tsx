import { Copy } from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/utils/toast-ref";

export type NewLogin = { name: string; username: string; password: string };

/** The generated password is returned once, so this is the only view of it. */
export default function NewLoginDialog({
  login,
  onClose,
}: {
  login: NewLogin | null;
  onClose: () => void;
}) {
  const copy = async () => {
    if (!login) return;
    try {
      await navigator.clipboard.writeText(
        `Username: ${login.username}\nPassword: ${login.password}`,
      );
      toast.success("Sign-in details copied");
    } catch {
      toast.error("Could not copy. Select the text and copy it.");
    }
  };

  return (
    <AlertDialog open={login !== null}>
      <AlertDialogContent onEscapeKeyDown={(e) => e.preventDefault()}>
        <AlertDialogHeader>
          <AlertDialogTitle>Faculty member added</AlertDialogTitle>
          <AlertDialogDescription>
            Share these sign-in details with {login?.name} now. The password is
            not shown again, and they must change it at first sign-in.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <dl className="space-y-3 rounded-md border border-border bg-surface-2 p-4">
          <div>
            <dt className="text-small text-text-2">Username</dt>
            <dd className="select-all break-all font-mono text-body text-head">
              {login?.username}
            </dd>
          </div>
          <div>
            <dt className="text-small text-text-2">One-time password</dt>
            <dd className="select-all break-all font-mono text-body text-head">
              {login?.password}
            </dd>
          </div>
        </dl>
        <AlertDialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={copy}>
            <Copy size={16} />
            Copy details
          </Button>
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
