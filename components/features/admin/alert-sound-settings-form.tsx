/**
 * @requirement REQ-143 - Maximum ring time for the staff alert sound
 * @srs REQ-SETTINGS-009
 *
 * Settings, Notifications, "Alert sound": how long the dashboard bell rings
 * for an unacknowledged alert before it stops by itself. 0 means ring until
 * the alert is acknowledged. Admin and super-admin only (the settings page and
 * the action both enforce it).
 */
'use client';

import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { updateAlertSoundSettingsAction } from '@/app/actions/staff-notifications/staff-notification-actions';
import {
  MAX_RING_MINUTES_LIMIT,
  parseMaxRingMinutes,
  type StaffAlertSoundSettings,
} from '@/lib/staff-alerts/staff-alert-rules';

interface AlertSoundSettingsFormProps {
  initialSettings: StaffAlertSoundSettings;
}

export function AlertSoundSettingsForm({
  initialSettings,
}: AlertSoundSettingsFormProps) {
  const { toast } = useToast();
  const [value, setValue] = useState(String(initialSettings.maxRingMinutes));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    // Reject anything that is not a whole number: never clamp or round.
    const parsed = parseMaxRingMinutes(
      value.trim() === '' ? NaN : Number(value)
    );
    if (!parsed.ok) {
      setError(parsed.message);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const res = await updateAlertSoundSettingsAction({
        maxRingMinutes: parsed.value,
      });
      if (res.success && res.data) {
        setValue(String(res.data.maxRingMinutes));
        toast({ title: 'Alert sound settings saved' });
      } else {
        setError(res.message ?? 'Could not save the alert sound settings');
        toast({
          title: res.message ?? 'Could not save the alert sound settings',
          variant: 'destructive',
        });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card data-testid="alert-sound-settings">
      <CardHeader>
        <CardTitle>Alert sound</CardTitle>
        <CardDescription>
          The dashboard bell rings for an unacknowledged alert until someone
          acknowledges it. Set a maximum ring time to make it stop by itself
          after that many minutes; the alert stays unacknowledged and escalation
          continues. Staff can also silence the sound in their own browser tab.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="max-ring-minutes">Maximum ring time (minutes)</Label>
          <Input
            id="max-ring-minutes"
            data-testid="max-ring-minutes"
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_RING_MINUTES_LIMIT}
            step={1}
            className="w-32"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby="max-ring-minutes-help"
          />
          <p
            id="max-ring-minutes-help"
            className="text-sm text-muted-foreground"
          >
            0 to {MAX_RING_MINUTES_LIMIT} whole minutes. 0 means ring until
            acknowledged.
          </p>
          {error && (
            <p
              className="text-sm text-destructive"
              role="alert"
              data-testid="max-ring-minutes-error"
            >
              {error}
            </p>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Limits: a browser tab that has been frozen or discarded to save memory
          cannot ring, and a closed browser cannot ring. Staff must also click
          &ldquo;enable&rdquo; once per session when their browser blocks sound.
          WhatsApp escalation is the backstop.
        </p>
        <Button
          onClick={save}
          disabled={saving}
          data-testid="max-ring-minutes-save"
        >
          {saving ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          Save
        </Button>
      </CardContent>
    </Card>
  );
}
