import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, MapPin, Plus, Star, Trash2, Users, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { hasPermission, PermissionFlags } from "@cord/shared/permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch, type ChannelDto, type GuildEventDto } from "@/lib/api";

export function EventsModal({
  guildId,
  myPermissions,
  events,
  channels,
  onClose,
}: {
  guildId: string;
  myPermissions: string;
  events: GuildEventDto[];
  channels: ChannelDto[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const canManageEvents = hasPermission(myPermissions, PermissionFlags.MANAGE_EVENTS);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [channelId, setChannelId] = useState("");
  const [location, setLocation] = useState("");
  const [startsAt, setStartsAt] = useState(() => {
    const d = new Date(Date.now() + 24 * 3600 * 1000);
    return d.toISOString().slice(0, 16);
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/guilds/${guildId}/events`, {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          channelId: channelId || null,
          location: location.trim() || undefined,
          startsAt: new Date(startsAt).toISOString(),
        }),
      }),
    onSuccess: () => {
      setName("");
      setDescription("");
      setLocation("");
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "events"] });
      toast.success("Scheduled event created");
    },
    onError: (err) => toast.error(err.message),
  });

  const rsvpMutation = useMutation({
    mutationFn: ({ eventId, interested }: { eventId: string; interested: boolean }) =>
      apiFetch(`/api/guilds/${guildId}/events/${eventId}/rsvp`, {
        method: interested ? "DELETE" : "PUT",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "events"] });
    },
    onError: (err) => toast.error(err.message),
  });

  const statusMutation = useMutation({
    mutationFn: ({
      eventId,
      status,
    }: {
      eventId: string;
      status: "scheduled" | "active" | "completed" | "canceled";
    }) =>
      apiFetch(`/api/guilds/${guildId}/events/${eventId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "events"] });
      toast.success("Event status updated");
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (eventId: string) =>
      apiFetch(`/api/guilds/${guildId}/events/${eventId}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guild", guildId, "events"] });
      toast.success("Event deleted");
    },
    onError: (err) => toast.error(err.message),
  });

  const nonCatChannels = channels.filter((c) => c.type !== "category");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2 backdrop-blur-xs sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl sm:max-h-[82vh]">
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2">
            <CalendarDays className="size-5 text-primary" />
            <h2 className="text-base font-semibold">Scheduled Events</h2>
          </div>
          <div className="flex items-center gap-2">
            {canManageEvents && (
              <Button size="xs" onClick={() => setCreateOpen((v) => !v)}>
                <Plus className="size-3.5" /> Create Event
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close events"
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
          {createOpen && (
            <form
              className="space-y-3 rounded-lg border border-border bg-background p-4"
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Event Name</Label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Release Party"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Starts At</Label>
                  <Input
                    type="datetime-local"
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Channel (optional)</Label>
                  <select
                    value={channelId}
                    onChange={(e) => setChannelId(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-base sm:text-sm"
                  >
                    <option value="">External location</option>
                    {nonCatChannels.map((c) => (
                      <option key={c.id} value={c.id}>
                        #{c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Location</Label>
                  <Input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. #general or Zoom link"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Description</Label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Agenda and details..."
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" size="xs" variant="outline" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="xs" disabled={createMutation.isPending}>
                  Schedule Event
                </Button>
              </div>
            </form>
          )}

          {events.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No scheduled events for this server yet.
            </p>
          ) : (
            events.map((ev) => (
              <div key={ev.id} className="rounded-xl border border-border bg-background p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-primary/15 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-primary uppercase">
                        {ev.status}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(ev.startsAt).toLocaleString()}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-base font-semibold">{ev.name}</h3>
                    {ev.description && (
                      <p className="mt-1 text-xs text-muted-foreground">{ev.description}</p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      {(ev.location || ev.channel) && (
                        <span className="flex items-center gap-1">
                          <MapPin className="size-3.5" />
                          {ev.location || `#${ev.channel?.name}`}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Users className="size-3.5" /> {ev.rsvpCount} interested
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant={ev.interestedByMe ? "secondary" : "default"}
                      onClick={() =>
                        rsvpMutation.mutate({ eventId: ev.id, interested: ev.interestedByMe })
                      }
                    >
                      <Star className="size-3.5" />
                      {ev.interestedByMe ? "Interested ✓" : "Interested"}
                    </Button>
                    {canManageEvents && (
                      <>
                        {ev.status === "scheduled" && (
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() =>
                              statusMutation.mutate({ eventId: ev.id, status: "active" })
                            }
                          >
                            Start
                          </Button>
                        )}
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => deleteMutation.mutate(ev.id)}
                          title="Delete event"
                        >
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
