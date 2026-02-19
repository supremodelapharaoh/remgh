import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface ChannelGateModalProps {
  open: boolean;
  onClose: () => void;
  variant: "guest" | "upgrade";
  onAction: () => void;
}

export default function ChannelGateModal({ open, onClose, variant, onAction }: ChannelGateModalProps) {
  const isGuest = variant === "guest";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isGuest
              ? "Create an account to use SMS/WhatsApp reminders"
              : "Upgrade to unlock SMS/WhatsApp"}
          </DialogTitle>
          <DialogDescription>
            {isGuest
              ? "SMS and WhatsApp reminders require an account. Sign up to continue."
              : "SMS and WhatsApp reminders are available on the paid plan."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={onClose}>
            {isGuest ? "Cancel" : "Not now"}
          </Button>
          <Button onClick={onAction}>
            {isGuest ? "Sign up" : "Upgrade"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
