import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Phone, AlertTriangle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

function normalizeGhanaPhone(raw: string): string | null {
  const digits = raw.replace(/[\s\-()]/g, "");
  if (/^0\d{9}$/.test(digits)) return "233" + digits.slice(1);
  if (/^233\d{9}$/.test(digits)) return digits;
  if (/^\+233\d{9}$/.test(digits)) return digits.slice(1);
  return null;
}

export function useProfileCompletion() {
  const { user } = useAuth();
  const userId = user?.id;

  const { data, isLoading } = useQuery({
    queryKey: ["profile-phone-completion", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("phone_number")
        .eq("id", userId!)
        .maybeSingle();

      if (error) throw error;
      const phone = data?.phone_number;
      return !phone || phone.startsWith("unknown_");
    },
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  return { needsPhone: !!userId && !!data, loading: !!userId && isLoading };
}

export default function ProfileCompletionPrompt() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { needsPhone } = useProfileCompletion();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  if (!user || !needsPhone) return null;

  const handleSave = async () => {
    setError("");
    const normalized = normalizeGhanaPhone(phone);
    if (!normalized) {
      setError("Enter a valid Ghana phone number (e.g. 0241234567, +233241234567)");
      return;
    }

    setSaving(true);
    // Check uniqueness
    const { data: existing } = await supabase
      .from("profiles")
      .select("id")
      .eq("phone_number", normalized)
      .neq("id", user.id)
      .maybeSingle();

    if (existing) {
      setError("This phone number is already registered to another account.");
      setSaving(false);
      return;
    }

    const { error: updateErr } = await supabase
      .from("profiles")
      .update({ phone_number: normalized })
      .eq("id", user.id);

    if (updateErr) {
      setError(updateErr.message);
      setSaving(false);
      return;
    }

    toast({ title: "Phone number saved", description: "Your profile has been updated." });
    queryClient.setQueryData(["profile-phone-completion", user.id], false);
    setSaving(false);
    setOpen(false);
  };

  return (
    <>
      <Alert variant="destructive" className="mb-4">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Complete your profile</AlertTitle>
        <AlertDescription className="flex items-center justify-between">
          <span>Add a phone number to your profile to use all features.</span>
          <Button size="sm" variant="outline" onClick={() => setOpen(true)} className="ml-3 shrink-0">
            Add Phone
          </Button>
        </AlertDescription>
      </Alert>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Phone Number</DialogTitle>
            <DialogDescription>Enter your Ghana phone number. We'll normalize it to the 233XXXXXXXXX format.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="profile-phone">Phone Number</Label>
              <div className="relative">
                <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="profile-phone"
                  type="tel"
                  placeholder="0241234567"
                  className="pl-9"
                  value={phone}
                  onChange={(e) => { setPhone(e.target.value); setError(""); }}
                />
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
            </div>
            <Button onClick={handleSave} disabled={saving} className="w-full">
              {saving ? "Saving..." : "Save Phone Number"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
