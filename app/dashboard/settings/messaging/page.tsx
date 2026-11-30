import { requireRole } from '@/lib/auth-middleware';
import { MessagingHealthService } from '@/services/messaging-health-service';
import type { TemplateStats } from '@/lib/messaging-health';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export const dynamic = 'force-dynamic';

/**
 * @requirement REQ-131 — Messaging health page (AC3)
 * @srs REQ-WA-021
 *
 * Admin and super-admin only. Shows counts and template names, never message
 * bodies, and never the access token (R-91).
 */
export default async function MessagingHealthPage() {
  await requireRole(['admin', 'super-admin']);
  const health = await MessagingHealthService.getHealth();

  const tokenText =
    health.token.state === 'valid'
      ? health.token.expiryKnown
        ? health.token.daysLeft === null
          ? 'Valid, does not expire'
          : `Valid, expires in ${health.token.daysLeft} day(s)`
        : 'Valid (expiry unknown: set WHATSAPP_APP_ID to see it)'
      : health.token.state === 'expiring'
        ? `Expires in ${health.token.daysLeft} day(s)`
        : health.token.state === 'invalid'
          ? 'Invalid'
          : 'Unknown';

  return (
    <div className="space-y-6" data-testid="messaging-health">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Messaging health</h1>
        <p className="text-muted-foreground">
          How WhatsApp sending is going: counts by template, template status at
          Meta, and the access token. Message text is never shown here.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Access token</CardTitle>
          <CardDescription>
            The token is never shown, only whether it is valid.
          </CardDescription>
        </CardHeader>
        <CardContent data-testid="token-status">{tokenText}</CardContent>
      </Card>

      {health.windows.map((w) => (
        <StatsCard key={w.days} days={w.days} rows={w.byTemplate} />
      ))}

      <Card>
        <CardHeader>
          <CardTitle>Held and missed</CardTitle>
          <CardDescription>
            Held: waiting for Meta to approve the template. 24-hour window
            misses: free-form replies that failed.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <p data-testid="window-misses">
            24-hour window misses (30 days): {health.windowMisses30d}
          </p>
          <div data-testid="held-messages">
            <p>
              Held awaiting template approval (30 days):{' '}
              {health.held30d.reduce((n, h) => n + h.count, 0)}
            </p>
            {health.held30d.length > 0 && (
              <ul className="list-disc pl-6 text-sm text-muted-foreground">
                {health.held30d.map((h) => (
                  <li key={h.template}>
                    {h.template}: {h.count}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Template status at Meta</CardTitle>
          <CardDescription>
            {health.templatesAvailable
              ? 'Read from Meta for this environment’s WhatsApp account.'
              : 'Meta could not be reached: showing the last status Meta sent.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {health.rejections.length > 0 && (
            <div className="mb-4" data-testid="template-rejections">
              <p className="font-medium">Rejected or paused</p>
              <ul className="list-disc pl-6 text-sm">
                {health.rejections.map((r) => (
                  <li key={r.name}>
                    {r.name}: {r.status}
                    {r.reason ? ` (${r.reason})` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Table data-testid="template-status">
            <TableHeader>
              <TableRow>
                <TableHead>Template</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {health.templates.map((t) => (
                <TableRow key={t.name}>
                  <TableCell>{t.name}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        t.status === 'APPROVED'
                          ? 'default'
                          : t.status === 'REJECTED' || t.status === 'PAUSED'
                            ? 'destructive'
                            : 'secondary'
                      }
                    >
                      {t.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Retention</CardTitle>
          <CardDescription>
            Message and notification content older than 12 months is cleared;
            counts stay.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-1" data-testid="retention-status">
          <p>Purge job: {health.retentionEnabled ? 'on' : 'off'}</p>
          <p className="text-sm text-muted-foreground">
            {health.retention
              ? `Last run ${health.retention.ranAt}: ${health.retention.incomingMessages} message(s) and ${health.retention.notificationLogs} notification log(s) cleared.`
              : 'Has not run yet.'}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function StatsCard({ days, rows }: { days: number; rows: TemplateStats[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Last {days} days</CardTitle>
        <CardDescription>
          Sent, delivered, read and failed by template. Held and switched-off
          messages are not counted.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table data-testid={`stats-${days}d`}>
          <TableHeader>
            <TableRow>
              <TableHead>Template</TableHead>
              <TableHead className="text-right">Sent</TableHead>
              <TableHead className="text-right">Delivered</TableHead>
              <TableHead className="text-right">Read</TableHead>
              <TableHead className="text-right">Failed</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  No WhatsApp messages in this period.
                </TableCell>
              </TableRow>
            )}
            {rows.map((r) => (
              <TableRow key={r.template} data-testid={`row-${r.template}`}>
                <TableCell>{r.template}</TableCell>
                <TableCell className="text-right">{r.sent}</TableCell>
                <TableCell className="text-right">{r.delivered}</TableCell>
                <TableCell className="text-right">{r.read}</TableCell>
                <TableCell className="text-right">{r.failed}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
