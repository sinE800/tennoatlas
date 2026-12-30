import { useState } from 'react';
import {
  BadgePercent,
  CalendarClock,
  ChevronDown,
  Crosshair,
  Gem,
  Gift,
  Globe2,
  Layers,
  MapPin,
  Radio,
  ScanLine,
  Skull,
  Sparkles,
  Star,
  Swords,
  Ticket,
  Timer,
  Trophy,
  User,
} from 'lucide-react';
import { Badge, Card, ImageWithFallback, SegmentedControl } from '@/components/ui';
import type { Arbitration, Nightwave, Sortie, SteelPath, Worldstate } from '@/lib/types';
import { cn, formatClock, formatCompact, formatDateTime, formatNumber, rewardAssetUrl } from '@/lib/utils';
import {
  formatLongDuration,
  getSortieMissions,
  isArbitrationLive,
  isSteelPathLive,
  parseDateMs,
  traderStatusLabel,
  type AlertView,
  type ArchimedeaView,
  type ChallengeView,
  type DealView,
  type EventView,
  type InvasionSideView,
  type InvasionView,
  type TraderSnapshot,
} from './worldHelpers';
import { EmptyHint, LiveTimer, PanelHeading, ProgressThin, RewardChips } from './WorldParts';

/* ------------------------------------------------------------------ */
/* Sortie du jour                                                      */
/* ------------------------------------------------------------------ */

export function SortiePanel({ sortie, now }: { sortie: Sortie | null; now: number }) {
  const missions = getSortieMissions(sortie);
  const endsAt = parseDateMs(sortie?.expiry);

  return (
    <Card padded={false} className="relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-br from-gold-400/[0.11] via-gold-400/[0.02] to-transparent"
        aria-hidden="true"
      />
      <div className="relative border-b border-white/[0.06] p-5">
        <PanelHeading
          icon={<Swords />}
          title="Sortie du jour"
          subtitle={
            sortie
              ? `${sortie.faction || 'Faction inconnue'} · Assassinat : ${sortie.boss || 'Boss inconnu'}`
              : 'Aucune sortie active'
          }
          action={
            endsAt !== null ? (
              <Badge tone="gold" icon={<Timer className="h-3 w-3" />} title="Temps restant avant la prochaine Sortie">
                <LiveTimer endsAt={endsAt} now={now} className="font-mono" pendingLabel="…" />
              </Badge>
            ) : undefined
          }
        />
      </div>
      <div className="relative space-y-2.5 p-5">
        {!sortie ? (
          <EmptyHint>La Sortie du jour n’est pas disponible pour le moment. Actualisez dans quelques instants.</EmptyHint>
        ) : missions.length === 0 ? (
          <EmptyHint>Les missions de cette Sortie ne sont pas encore détaillées par l’API.</EmptyHint>
        ) : (
          missions.map((mission) => (
            <div
              key={`${mission.index}-${mission.node ?? 'node'}`}
              className="flex gap-3 rounded-xl border border-white/[0.055] bg-white/[0.022] p-3"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-gold-400/25 bg-gold-400/10 font-mono text-[11px] font-semibold text-gold-300">
                {mission.index}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <p className="text-sm font-medium text-slate-100">{mission.missionType || 'Mission'}</p>
                  {mission.node && <p className="text-xs text-slate-400">{mission.node}</p>}
                </div>
                {mission.modifier && (
                  <p className="mt-2 inline-flex w-fit items-center rounded-md border border-coral-400/20 bg-coral-400/[0.07] px-2 py-0.5 text-[10px] font-medium text-coral-400">
                    {mission.modifier}
                  </p>
                )}
                {mission.modifierDescription && (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{mission.modifierDescription}</p>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Chasse à l'Archonte                                                 */
/* ------------------------------------------------------------------ */

export function ArchonPanel({ archon, now }: { archon: Sortie | null; now: number }) {
  const missions = getSortieMissions(archon);
  const endsAt = parseDateMs(archon?.expiry);

  return (
    <Card padded={false} className="relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-br from-violet-400/[0.13] via-violet-400/[0.02] to-transparent"
        aria-hidden="true"
      />
      <div className="relative border-b border-white/[0.06] p-5">
        <PanelHeading
          icon={<Skull />}
          iconClassName="border-violet-400/20 bg-violet-400/[0.08] text-violet-300"
          title="Chasse à l’Archonte"
          subtitle={
            archon
              ? `${archon.faction || 'Narmer'} · ${archon.boss || 'Archonte'}`
              : 'Aucune chasse active'
          }
          action={
            endsAt !== null ? (
              <Badge tone="violet" icon={<Timer className="h-3 w-3" />} title="Temps restant avant la prochaine chasse">
                <LiveTimer endsAt={endsAt} now={now} className="font-mono" pendingLabel="…" />
              </Badge>
            ) : undefined
          }
        />
      </div>
      <div className="relative space-y-2.5 p-5">
        {!archon ? (
          <EmptyHint>La Chasse à l’Archonte de la semaine n’est pas disponible pour le moment.</EmptyHint>
        ) : missions.length === 0 ? (
          <EmptyHint>Les missions de cette chasse ne sont pas encore détaillées par l’API.</EmptyHint>
        ) : (
          missions.map((mission) => (
            <div
              key={`${mission.index}-${mission.node ?? 'node'}`}
              className="flex gap-3 rounded-xl border border-white/[0.055] bg-white/[0.022] p-3"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-violet-400/25 bg-violet-400/10 font-mono text-[11px] font-semibold text-violet-300">
                {mission.index}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <p className="text-sm font-medium text-slate-100">{mission.missionType || 'Mission'}</p>
                  {mission.node && <p className="text-xs text-slate-400">{mission.node}</p>}
                </div>
                {mission.faction && <p className="mt-1 text-[11px] text-slate-400">{mission.faction}</p>}
              </div>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Arbitrage                                                           */
/* ------------------------------------------------------------------ */

export function ArbitrationPanel({
  arbitration,
  now,
}: {
  arbitration: Arbitration | null | undefined;
  now: number;
}) {
  const live = isArbitrationLive(arbitration, now);
  const endsAt = parseDateMs(arbitration?.expiry);
  const remaining = live && endsAt !== null ? endsAt - now : 0;

  return (
    <Card>
      <PanelHeading
        icon={<Crosshair />}
        iconClassName="border-coral-400/20 bg-coral-400/[0.08] text-coral-400"
        title="Arbitrage"
        subtitle={live ? 'Mission spéciale en cours' : 'Aucune mission active'}
        action={
          live && endsAt !== null ? (
            <Badge tone="coral" icon={<Timer className="h-3 w-3" />} title="Temps restant">
              {remaining > 0 ? formatClock(remaining) : '…'}
            </Badge>
          ) : undefined
        }
      />
      {live && arbitration ? (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="gold" icon={<Crosshair className="h-3 w-3" />}>
              {arbitration.type || 'Mission'}
            </Badge>
            {arbitration.enemy && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                <Skull className="h-3 w-3 text-slate-400" aria-hidden="true" />
                {arbitration.enemy}
              </span>
            )}
          </div>
          <p className="font-display text-lg font-semibold leading-tight text-slate-50">
            {arbitration.node || 'Nœud inconnu'}
          </p>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.055] bg-white/[0.022] px-3 py-2.5 text-[11px] text-slate-400">
            <span>Rotation en cours</span>
            <LiveTimer endsAt={endsAt} now={now} className="font-mono text-slate-200" />
          </div>
        </div>
      ) : (
        <EmptyHint className="mt-4">
          Aucun arbitrage disponible pour le moment. Actualisez pour vérifier la prochaine rotation.
        </EmptyHint>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Voie de l'Acier                                                     */
/* ------------------------------------------------------------------ */

export function SteelPathPanel({
  steelPath,
  now,
}: {
  steelPath: SteelPath | null | undefined;
  now: number;
}) {
  const active = isSteelPathLive(steelPath, now) ? steelPath : null;
  const endsAt = parseDateMs(active?.expiry);
  const incursionsEndsAt = parseDateMs(active?.incursions?.expiry);
  const current = active?.currentReward && active.currentReward.name ? active.currentReward : null;
  const rotation = Array.isArray(active?.rotation)
    ? active.rotation.filter((reward) => Boolean(reward && reward.name))
    : [];
  const evergreensCount = Array.isArray(active?.evergreens) ? active.evergreens.length : 0;

  return (
    <Card padded={false} className="relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-br from-gold-400/[0.10] via-gold-400/[0.02] to-transparent"
        aria-hidden="true"
      />
      <div className="relative border-b border-white/[0.06] p-5">
        <PanelHeading
          icon={<Trophy />}
          title="Voie de l’Acier"
          subtitle="Palier hebdomadaire & rotations"
          action={
            endsAt !== null ? (
              <Badge tone="gold" icon={<Timer className="h-3 w-3" />} title="Temps restant avant la rotation hebdomadaire">
                <LiveTimer endsAt={endsAt} now={now} className="font-mono" pendingLabel="…" />
              </Badge>
            ) : undefined
          }
        />
      </div>
      <div className="relative p-5">
        {!active ? (
          <EmptyHint>Aucune rotation de la Voie de l’Acier n’est disponible pour le moment.</EmptyHint>
        ) : (
          <>
            {current && (
              <div className="rounded-xl border border-gold-400/20 bg-gold-400/[0.06] p-3.5">
                <p className="label-caps !text-gold-300/75">Récompense en cours</p>
                <div className="mt-1.5 flex items-start justify-between gap-3">
                  <p className="font-display text-base font-semibold leading-snug text-slate-50">{current.name}</p>
                  <Badge tone="gold" className="shrink-0 font-mono" title="Coût en Essence d’acier">
                    {formatNumber(current.cost)} EA
                  </Badge>
                </div>
              </div>
            )}

            {rotation.length > 0 && (
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="label-caps">Paliers de rotation</p>
                  <span className="text-[10px] text-slate-400">{rotation.length} {rotation.length > 1 ? 'paliers' : 'palier'}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {rotation.map((reward, index) => {
                    const isCurrent = Boolean(
                      current && reward.name === current.name && reward.cost === current.cost,
                    );
                    return (
                      <span
                        key={`${reward.name}-${reward.cost}-${index}`}
                        className={cn(
                          'inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px]',
                          isCurrent
                            ? 'border-gold-400/30 bg-gold-400/[0.10] text-gold-200'
                            : 'border-white/[0.07] bg-white/[0.03] text-slate-300',
                        )}
                        title={`${reward.name} — ${formatNumber(reward.cost)} Essence d’acier`}
                      >
                        <span className="max-w-[190px] truncate">{reward.name}</span>
                        <span className="shrink-0 font-mono text-[10px] text-slate-400">{formatNumber(reward.cost)}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {incursionsEndsAt !== null && (
              <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-white/[0.055] bg-white/[0.022] px-3 py-2.5 text-[11px] text-slate-400">
                <span>Incursions</span>
                <LiveTimer endsAt={incursionsEndsAt} now={now} className="font-mono text-slate-200" />
              </div>
            )}

            <p className="mt-3 text-[10px] leading-relaxed text-slate-400">
              EA = Essence d’acier
              {evergreensCount > 0 ? ` · ${formatNumber(evergreensCount)} récompenses permanentes disponibles` : ''}
            </p>
          </>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Archimédéas                                                         */
/* ------------------------------------------------------------------ */

function archimedeaKey(item: ArchimedeaView, index: number): string {
  return item.id || `${item.code}-${index}`;
}

export function ArchimedeaPanel({ items, now }: { items: ArchimedeaView[]; now: number }) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const keyed = items.map((item, index) => ({ key: archimedeaKey(item, index), item }));
  const activeEntry = keyed.find((entry) => entry.key === selectedKey) ?? keyed[0];

  if (!activeEntry) {
    return (
      <Card padded={false}>
        <div className="p-5">
          <PanelHeading
            icon={<Layers />}
            iconClassName="border-violet-400/20 bg-violet-400/[0.08] text-violet-300"
            title="Archimédéas"
            subtitle="Défis hebdomadaires · déviations, risques et modificateurs"
          />
          <EmptyHint className="mt-4">Aucune Archimédéa n’est disponible pour le moment.</EmptyHint>
        </div>
      </Card>
    );
  }

  const active = activeEntry.item;
  const endsAt = active.endsAt;
  const remaining = endsAt !== null ? endsAt - now : 0;

  return (
    <Card padded={false} className="relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-br from-violet-400/[0.11] via-violet-400/[0.02] to-transparent"
        aria-hidden="true"
      />
      <div className="relative border-b border-white/[0.06] p-5">
        <PanelHeading
          icon={<Layers />}
          iconClassName="border-violet-400/20 bg-violet-400/[0.08] text-violet-300"
          title="Archimédéas"
          subtitle="Défis hebdomadaires · déviations, risques et modificateurs personnels"
          action={
            endsAt !== null ? (
              <Badge tone="violet" icon={<Timer className="h-3 w-3" />} title="Temps restant avant la rotation hebdomadaire">
                <LiveTimer endsAt={endsAt} now={now} className="font-mono" pendingLabel="…" />
              </Badge>
            ) : undefined
          }
        />
        {keyed.length > 1 && (
          <SegmentedControl
            options={keyed.map(({ key, item }, index) => ({
              value: key,
              label: item.code || `Série ${index + 1}`,
            }))}
            value={activeEntry.key}
            onChange={setSelectedKey}
            size="sm"
            ariaLabel="Choisir une Archimédéa"
            className="mt-4"
          />
        )}
      </div>

      <div className="relative p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-violet-300">{active.code}</span>
            <span className="text-slate-400">·</span>
            <span>
              {active.missions.length} {active.missions.length > 1 ? 'missions' : 'mission'}
            </span>
          </p>
          {endsAt !== null && (
            <span className="font-mono text-[10px] text-slate-400 tabular-nums" title="Temps restant">
              {remaining > 0 ? formatLongDuration(remaining) : 'Mise à jour…'}
            </span>
          )}
        </div>

        {active.missions.length === 0 ? (
          <EmptyHint className="mt-3">Les missions de cette Archimédéa ne sont pas détaillées.</EmptyHint>
        ) : (
          <div className="mt-3 grid gap-2.5 lg:grid-cols-3">
            {active.missions.map((mission, index) => (
              <div
                key={`${activeEntry.key}-${index}`}
                className="flex flex-col rounded-xl border border-white/[0.06] bg-white/[0.024] p-3.5"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-violet-400/25 bg-violet-400/10 font-mono text-[10px] font-semibold text-violet-300">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-100">{mission.missionType}</p>
                    {mission.faction && <p className="truncate text-[10px] text-slate-400">{mission.faction}</p>}
                  </div>
                </div>

                {mission.deviation?.name && (
                  <div className="mt-3 rounded-lg border border-violet-400/15 bg-violet-400/[0.055] px-2.5 py-2">
                    <p className="text-[11px] font-medium leading-snug text-violet-200">{mission.deviation.name}</p>
                    {mission.deviation.description && (
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{mission.deviation.description}</p>
                    )}
                  </div>
                )}

                {mission.risks.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {mission.risks.map((risk, riskIndex) => (
                      <div key={`${risk.name}-${riskIndex}`} className="flex items-start gap-2">
                        <span
                          className={cn(
                            'mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider',
                            risk.isHard ? 'bg-coral-400/10 text-coral-400' : 'bg-white/[0.05] text-slate-400',
                          )}
                          title={risk.isHard ? 'Risque supplémentaire en mode Élite' : 'Risque de base'}
                        >
                          {risk.isHard ? 'Élite' : 'Base'}
                        </span>
                        <p className="min-w-0 text-[11px] leading-relaxed text-slate-400">
                          <span className="font-medium text-slate-200">{risk.name}</span>
                          {risk.description ? ` — ${risk.description}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {active.personalModifiers.length > 0 && (
          <details className="group mt-3 rounded-xl border border-white/[0.06] bg-white/[0.02] open:bg-white/[0.03]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-3 text-xs font-medium text-slate-200 [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-2">
                <User className="h-3.5 w-3.5 text-gold-400" aria-hidden="true" />
                Modificateurs personnels
                <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] leading-none text-slate-400">
                  {active.personalModifiers.length}
                </span>
              </span>
              <ChevronDown
                className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="grid gap-2.5 border-t border-white/[0.06] px-3.5 py-3.5 sm:grid-cols-2">
              {active.personalModifiers.map((modifier, index) => (
                <div key={`${modifier.name}-${index}`} className="text-[11px] leading-relaxed">
                  <p className="font-medium text-slate-200">{modifier.name}</p>
                  {modifier.description && <p className="mt-0.5 text-slate-400">{modifier.description}</p>}
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Voyageurs                                                           */
/* ------------------------------------------------------------------ */

export function TraderPanel({ trader, now }: { trader: TraderSnapshot; now: number }) {
  const isVarzia = trader.key === 'varzia';
  const active = trader.state === 'active';
  const upcoming = trader.state === 'upcoming';
  const Icon = isVarzia ? Ticket : Gem;
  const status = traderStatusLabel(trader);
  const remaining = trader.targetAt !== null ? trader.targetAt - now : 0;
  const targetDate = trader.targetAt !== null ? new Date(trader.targetAt).toISOString() : null;

  return (
    <Card padded={false} className="relative flex h-full flex-col overflow-hidden">
      <div
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-br to-transparent',
          isVarzia
            ? 'from-violet-400/[0.12] via-violet-400/[0.02]'
            : 'from-gold-400/[0.12] via-gold-400/[0.02]',
        )}
        aria-hidden="true"
      />
      <div className="relative border-b border-white/[0.06] p-5">
        <PanelHeading
          icon={<Icon />}
          iconClassName={
            isVarzia
              ? 'border-violet-400/20 bg-violet-400/[0.08] text-violet-300'
              : 'border-gold-400/20 bg-gold-400/[0.08] text-gold-300'
          }
          title={trader.name}
          subtitle={
            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                {trader.location}
              </span>
              <span className="text-slate-400">·</span>
              <span>{trader.currencyLabel}</span>
            </span>
          }
          action={
            <Badge tone={active ? (isVarzia ? 'violet' : 'gold') : upcoming ? 'ice' : 'neutral'} dot>
              {status}
            </Badge>
          }
        />

        {(active || upcoming) && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-black/20 px-3.5 py-3">
            <div className="min-w-0">
              <p className="label-caps">{active ? 'Présent encore' : 'Arrivée dans'}</p>
              {targetDate && (
                <p className="mt-1 truncate text-[11px] text-slate-400">
                  {active ? 'Jusqu’au' : 'Le'} {formatDateTime(targetDate)}
                </p>
              )}
            </div>
            <span
              className={cn(
                'shrink-0 font-mono text-lg font-medium tabular-nums',
                isVarzia ? 'text-violet-200' : 'text-gold-200',
              )}
            >
              {remaining > 0 ? formatLongDuration(remaining) : 'Mise à jour…'}
            </span>
          </div>
        )}
      </div>

      <div className="relative flex-1 p-5">
        {!active ? (
          <EmptyHint>
            {upcoming
              ? 'L’inventaire sera révélé dès l’arrivée du marchand.'
              : trader.state === 'ended'
                ? 'Cette visite est terminée. Le prochain passage apparaîtra ici.'
                : 'Aucune visite programmée pour le moment.'}
          </EmptyHint>
        ) : trader.inventory.length === 0 ? (
          <EmptyHint>L’inventaire de cette visite n’est pas encore communiqué.</EmptyHint>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="label-caps">Inventaire de la visite</p>
              <Badge tone="neutral">
                {formatNumber(trader.inventory.length)} {trader.inventory.length > 1 ? 'objets' : 'objet'}
              </Badge>
            </div>
            <ul className="scroll-thin mt-2.5 max-h-[360px] space-y-0.5 overflow-y-auto pr-1">
              {trader.inventory.map((item, index) => (
                <li
                  key={`${item.uniqueName ?? item.item}-${index}`}
                  className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-xs odd:bg-white/[0.022]"
                >
                  <span className="min-w-0 flex-1 truncate text-slate-300" title={item.item}>
                    {item.item}
                  </span>
                  <span className="flex shrink-0 items-center gap-2.5 font-mono text-[11px] tabular-nums">
                    {typeof item.ducats === 'number' && item.ducats > 0 && (
                      <span
                        className={isVarzia ? 'text-violet-300' : 'text-gold-300'}
                        title={isVarzia ? `${formatNumber(item.ducats)} Aya` : `${formatNumber(item.ducats)} Ducats`}
                      >
                        {formatNumber(item.ducats)} {isVarzia ? 'Aya' : 'Ducats'}
                      </span>
                    )}
                    {!isVarzia && typeof item.credits === 'number' && item.credits > 0 && (
                      <span className="text-slate-400" title={`${formatNumber(item.credits)} crédits`}>
                        {formatCompact(item.credits)} cr.
                      </span>
                    )}
                    {(!item.ducats || item.ducats <= 0) && (isVarzia || !item.credits || item.credits <= 0) && (
                      <span className="text-slate-400">—</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2.5 text-[10px] leading-relaxed text-slate-400">
              {isVarzia
                ? 'Tarifs affichés en Aya (Prime Resurgence).'
                : 'Tarifs affichés en Ducats et crédits ; faites défiler pour voir tout l’inventaire.'}
            </p>
          </>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Invasions                                                           */
/* ------------------------------------------------------------------ */

function InvasionSide({ side, align }: { side: InvasionSideView; align: 'left' | 'right' }) {
  return (
    <div className={cn('min-w-0', align === 'right' && 'text-right')}>
      <p className="truncate text-[11px] font-medium text-slate-200">{side.faction}</p>
      <div className={cn('mt-1 flex items-center gap-1.5', align === 'right' && 'flex-row-reverse')}>
        {side.rewardSummary && side.reward?.thumbnail && (
          <ImageWithFallback
            src={rewardAssetUrl(side.reward.thumbnail)}
            alt=""
            className="h-4 w-4 shrink-0 object-contain"
            fallbackClassName="hidden"
          />
        )}
        <p
          className="min-w-0 truncate text-[10px] text-slate-400"
          title={side.rewardSummary || 'Aucune récompense annoncée'}
        >
          {side.rewardSummary || 'Aucune récompense'}
        </p>
      </div>
    </div>
  );
}

export function InvasionsPanel({ invasions }: { invasions: InvasionView[] }) {
  return (
    <Card padded={false} className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-white/[0.06] p-5">
        <PanelHeading
          icon={<Globe2 />}
          iconClassName="border-ice-400/20 bg-ice-400/[0.08] text-ice-300"
          title="Invasions"
          subtitle="Chaque camp promet sa récompense : l’issue du conflit départagera les joueurs."
          action={
            <Badge tone={invasions.length > 0 ? 'ice' : 'neutral'} dot>
              {invasions.length} en cours
            </Badge>
          }
        />
      </div>
      <div className="flex-1 p-4 sm:p-5">
        {invasions.length === 0 ? (
          <EmptyHint>Aucune invasion active. Le Système connaît un calme rare.</EmptyHint>
        ) : (
          <div className="scroll-thin max-h-[560px] space-y-2 overflow-y-auto pr-1">
            {invasions.map((view) => (
              <div
                key={view.invasion.id}
                className="rounded-xl border border-white/[0.055] bg-white/[0.022] p-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-100">{view.node}</p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">{view.desc}</p>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-medium text-ice-300 tabular-nums">
                    {Math.round(view.percent)} %
                  </span>
                </div>
                <ProgressThin
                  value={view.percent}
                  className="mt-2.5"
                  barClassName="bg-gradient-to-r from-ice-500 to-violet-400"
                  label={`Avancement de l’invasion à ${view.node}`}
                />
                <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-start gap-2">
                  <InvasionSide side={view.attacker} align="left" />
                  <span className="pt-0.5 text-[9px] font-semibold uppercase tracking-widest text-slate-400">vs</span>
                  <InvasionSide side={view.defender} align="right" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Alertes                                                             */
/* ------------------------------------------------------------------ */

export function AlertsPanel({ alerts, now }: { alerts: AlertView[]; now: number }) {
  return (
    <Card padded={false} className="overflow-hidden">
      <div className="border-b border-white/[0.06] p-5">
        <PanelHeading
          icon={<Gift />}
          title="Alertes"
          subtitle="Récompenses limitées dans le temps."
          action={<Badge tone={alerts.length > 0 ? 'gold' : 'neutral'}>{alerts.length}</Badge>}
        />
      </div>
      <div className="p-4">
        {alerts.length === 0 ? (
          <EmptyHint>Aucune alerte active pour le moment.</EmptyHint>
        ) : (
          <div className="scroll-thin max-h-[330px] space-y-2 overflow-y-auto pr-1">
            {alerts.map((alert) => (
              <div
                key={alert.alert.id}
                className="rounded-xl border border-gold-400/[0.13] bg-gold-400/[0.035] p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 text-sm font-medium leading-snug text-slate-100">{alert.title}</p>
                  {alert.endsAt !== null && (
                    <Badge
                      tone="neutral"
                      icon={<Timer className="h-3 w-3" />}
                      title="Temps restant"
                      className="shrink-0"
                    >
                      <LiveTimer endsAt={alert.endsAt} now={now} className="font-mono" pendingLabel="…" />
                    </Badge>
                  )}
                </div>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
                  <span className="font-medium text-slate-300">{alert.missionType}</span>
                  <span className="text-slate-400">·</span>
                  <span>{alert.node}</span>
                  <span className="text-slate-400">·</span>
                  <span>{alert.faction}</span>
                  {alert.levels && (
                    <>
                      <span className="text-slate-400">·</span>
                      <span>{alert.levels}</span>
                    </>
                  )}
                </p>
                {alert.rewardSummary && <RewardChips reward={alert.reward} max={4} className="mt-2.5" />}
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Offres du jour                                                      */
/* ------------------------------------------------------------------ */

export function DealsPanel({ deals, now }: { deals: DealView[]; now: number }) {
  return (
    <Card padded={false} className="overflow-hidden">
      <div className="border-b border-white/[0.06] p-5">
        <PanelHeading
          icon={<BadgePercent />}
          iconClassName="border-mint-400/20 bg-mint-400/[0.08] text-mint-300"
          title="Offres du jour"
          subtitle="Offre flash du marché : stock et temps limités."
          action={<Badge tone={deals.length > 0 ? 'mint' : 'neutral'}>{deals.length}</Badge>}
        />
      </div>
      <div className="p-4">
        {deals.length === 0 ? (
          <EmptyHint>Aucune offre du jour en cours.</EmptyHint>
        ) : (
          <div className="space-y-2">
            {deals.map((deal) => (
              <div
                key={deal.id}
                className="rounded-xl border border-mint-400/[0.13] bg-mint-400/[0.03] p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-100">{deal.item}</p>
                    <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="font-mono text-base font-medium text-gold-200">
                        {formatNumber(deal.salePrice)}{' '}
                        <span className="font-sans text-[10px] text-slate-400">platinum</span>
                      </span>
                      {deal.originalPrice !== null && (
                        <span className="font-mono text-[11px] text-slate-400 line-through">
                          {formatNumber(deal.originalPrice)}
                        </span>
                      )}
                      {deal.discount > 0 && <Badge tone="mint">-{formatNumber(deal.discount)} %</Badge>}
                    </p>
                  </div>
                  {deal.endsAt !== null && (
                    <Badge
                      tone="neutral"
                      icon={<Timer className="h-3 w-3" />}
                      title="Temps restant"
                      className="shrink-0"
                    >
                      <LiveTimer endsAt={deal.endsAt} now={now} className="font-mono" pendingLabel="…" />
                    </Badge>
                  )}
                </div>
                {deal.total > 0 && (
                  <div className="mt-3">
                    <ProgressThin
                      value={deal.stockPercent}
                      barClassName="bg-gradient-to-r from-mint-500 to-mint-300"
                      label={`Stock écoulé pour ${deal.item}`}
                    />
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                      <span>
                        {formatNumber(deal.sold)} / {formatNumber(deal.total)} écoulés
                      </span>
                      <span className="font-mono tabular-nums">{Math.round(deal.stockPercent)} %</span>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Simaris                                                             */
/* ------------------------------------------------------------------ */

export function SimarisPanel({ simaris }: { simaris: Worldstate['simaris'] }) {
  const target = simaris?.target?.trim();
  const active = simaris?.isTargetActive === true;
  return (
    <Card padded={false} className="p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ice-400/20 bg-ice-400/[0.08] text-ice-300"
            aria-hidden="true"
          >
            <ScanLine className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="label-caps">Cephalon Simaris</p>
            <p className="mt-0.5 truncate font-display text-sm font-semibold text-slate-100">
              {target || 'Aucune cible signalée'}
            </p>
          </div>
        </div>
        {target && (
          <Badge tone={active ? 'mint' : 'neutral'} dot className="shrink-0">
            {active ? 'Chasse active' : 'Cible signalée'}
          </Badge>
        )}
      </div>
      {target && (
        <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400">
          Cible de synthèse quotidienne de Cephalon Simaris. Scannez-la avec le Scanner de synthèse pour progresser
          auprès du Cephalon.
        </p>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Nightwave                                                           */
/* ------------------------------------------------------------------ */

export function NightwavePanel({
  nightwave,
  challenges,
  now,
}: {
  nightwave: Nightwave | null | undefined;
  challenges: ChallengeView[];
  now: number;
}) {
  const season = typeof nightwave?.season === 'number' ? nightwave.season : null;
  const seasonEndsAt = parseDateMs(nightwave?.expiry);

  return (
    <Card padded={false} className="overflow-hidden">
      <div className="border-b border-white/[0.06] p-5">
        <PanelHeading
          icon={<Radio />}
          iconClassName="border-violet-400/20 bg-violet-400/[0.08] text-violet-300"
          title="Nightwave"
          subtitle={
            season !== null
              ? `Saison ${season} · ${challenges.length} ${challenges.length > 1 ? 'défis actifs' : 'défi actif'}`
              : 'Ondes Nocturnes'
          }
          action={
            <>
              {season !== null && <Badge tone="violet">Saison {season}</Badge>}
              {seasonEndsAt !== null && (
                <Badge
                  tone="neutral"
                  icon={<CalendarClock className="h-3 w-3" />}
                  title="Temps restant avant la fin de la saison"
                >
                  <span className="text-slate-400">Fin dans</span>
                  <LiveTimer endsAt={seasonEndsAt} now={now} className="font-mono" pendingLabel="…" />
                </Badge>
              )}
            </>
          }
        />
      </div>
      <div className="p-4 sm:p-5">
        {challenges.length === 0 ? (
          <EmptyHint>Aucun défi Nightwave actif pour le moment.</EmptyHint>
        ) : (
          <div className="scroll-thin grid max-h-[520px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {challenges.map((challenge) => (
              <div
                key={challenge.key}
                className="rounded-xl border border-white/[0.055] bg-white/[0.022] p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <Badge tone={challenge.tone}>{challenge.kindLabel}</Badge>
                  <div className="flex shrink-0 items-center gap-2.5">
                    {challenge.reputation > 0 && (
                      <span
                        className="inline-flex items-center gap-1 font-mono text-[10px] text-ice-300"
                        title="Réputation Nightwave"
                      >
                        <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                        +{formatNumber(challenge.reputation)}
                      </span>
                    )}
                    {challenge.endsAt !== null && (
                      <span
                        className="font-mono text-[10px] text-slate-400 tabular-nums"
                        title="Temps restant"
                      >
                        {challenge.remainingMs !== null && challenge.remainingMs > 0
                          ? formatClock(challenge.remainingMs)
                          : '…'}
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-2 text-sm font-medium leading-snug text-slate-100">{challenge.title}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{challenge.desc}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Événements (affichés uniquement s'il y en a)                        */
/* ------------------------------------------------------------------ */

export function EventsPanel({ events, now }: { events: EventView[]; now: number }) {
  if (events.length === 0) return null;
  return (
    <Card padded={false} className="overflow-hidden">
      <div className="border-b border-white/[0.06] p-5">
        <PanelHeading
          icon={<Sparkles />}
          title="Événements en cours"
          subtitle="Opérations et objectifs communautaires limités dans le temps."
          action={<Badge tone="gold">{events.length}</Badge>}
        />
      </div>
      <div className="grid gap-2.5 p-4 sm:grid-cols-2 sm:p-5">
        {events.map((event) => (
          <div key={event.id} className="rounded-xl border border-gold-400/[0.13] bg-gold-400/[0.03] p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 text-sm font-medium leading-snug text-slate-100">{event.title}</p>
              {event.endsAt !== null && (
                <Badge tone="neutral" icon={<Timer className="h-3 w-3" />} title="Temps restant" className="shrink-0">
                  <LiveTimer endsAt={event.endsAt} now={now} className="font-mono" pendingLabel="…" />
                </Badge>
              )}
            </div>
            {event.description && (
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{event.description}</p>
            )}
            {(event.node || event.faction) && (
              <p className="mt-2 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
                {event.node && <span>{event.node}</span>}
                {event.node && event.faction && <span className="text-slate-400">·</span>}
                {event.faction && <span>{event.faction}</span>}
              </p>
            )}
            {event.progress !== null && (
              <div className="mt-3">
                <ProgressThin value={event.progress} barClassName="bg-gradient-to-r from-gold-500 to-gold-300" />
                <p className="mt-1.5 text-right font-mono text-[10px] text-slate-400 tabular-nums">
                  {Math.round(event.progress)} %
                </p>
              </div>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}

