import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  ExternalLink,
  Info,
  Save,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { Badge, Button, Input, Select } from '@/components/ui';
import { openExternal } from '@/lib/desktop';
import type { Language, Platform } from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';
import { ApiHealthCard } from './ApiHealthCard';
import { DataCard } from './DataCard';
import { OverlaySettingsCard } from './OverlaySettingsCard';
import { InlineFeedback, SettingRow, SettingsCard } from './SettingsControls';

const PLATFORM_OPTIONS: Array<{ value: Platform; label: string }> = [
  { value: 'pc', label: 'PC' },
  { value: 'ps4', label: 'PlayStation' },
  { value: 'xb1', label: 'Xbox' },
  { value: 'swi', label: 'Nintendo Switch' },
];

const LANGUAGE_OPTIONS: Array<{ value: Language; label: string }> = [
  { value: 'fr', label: 'Français' },
  { value: 'en', label: 'English' },
];

const REFRESH_OPTIONS = [
  { value: 30, label: '30 secondes' },
  { value: 60, label: '60 secondes' },
  { value: 120, label: '2 minutes' },
  { value: 300, label: '5 minutes' },
];

function ProfileCard() {
  const displayName = useAppStore((state) => state.displayName);
  const platform = useAppStore((state) => state.platform);
  const language = useAppStore((state) => state.language);
  const refreshSeconds = useAppStore((state) => state.refreshSeconds);
  const setDisplayName = useAppStore((state) => state.setDisplayName);
  const setPlatform = useAppStore((state) => state.setPlatform);
  const setLanguage = useAppStore((state) => state.setLanguage);
  const setRefreshSeconds = useAppStore((state) => state.setRefreshSeconds);
  // Références surveillées : un import ou une réinitialisation remplace ces objets/tableaux.
  // On resynchronise alors le brouillon de pseudo, même si le pseudo stocké n'a pas changé.
  const favoritesRef = useAppStore((state) => state.favorites);
  const trackedRef = useAppStore((state) => state.tracked);
  const masteredRef = useAppStore((state) => state.mastered);
  const ownedRef = useAppStore((state) => state.owned);

  const [draftName, setDraftName] = useState(displayName);
  const [nameSaved, setNameSaved] = useState(false);
  const savedTimer = useRef<number | null>(null);

  useEffect(() => {
    setDraftName(displayName);
  }, [displayName]);

  // Un import ou une réinitialisation remplace ces tableaux : on resynchronise le brouillon.
  // Les réglages d'overlay n'entrent pas dans les dépendances pour ne pas effacer un pseudo en cours de saisie.
  useEffect(() => {
    setDraftName(useAppStore.getState().displayName);
    setNameSaved(false);
  }, [favoritesRef, trackedRef, masteredRef, ownedRef]);

  useEffect(
    () => () => {
      if (savedTimer.current !== null) window.clearTimeout(savedTimer.current);
    },
    [],
  );

  const refreshOptions = REFRESH_OPTIONS.some((option) => option.value === refreshSeconds)
    ? REFRESH_OPTIONS
    : [...REFRESH_OPTIONS, { value: refreshSeconds, label: `${refreshSeconds} secondes` }].sort((a, b) => a.value - b.value);

  const trimmed = draftName.trim();
  const dirty = trimmed !== displayName;
  const canSave = dirty && trimmed.length > 0;

  const handleSaveName = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSave) return;
    setDisplayName(trimmed);
    setDraftName(trimmed.slice(0, 32));
    setNameSaved(true);
    if (savedTimer.current !== null) window.clearTimeout(savedTimer.current);
    savedTimer.current = window.setTimeout(() => setNameSaved(false), 3000);
  };

  return (
    <SettingsCard
      icon={<UserRound className="h-5 w-5" aria-hidden="true" />}
      title="Profil & préférences"
      description="Identité affichée, plateforme et rythme de rafraîchissement des données de jeu."
    >
      <form onSubmit={handleSaveName} className="space-y-2" noValidate>
        <label htmlFor="settings-display-name" className="block text-sm font-medium text-slate-100">
          Nom affiché
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="settings-display-name"
            value={draftName}
            onChange={(event) => {
              setDraftName(event.target.value);
              setNameSaved(false);
            }}
            maxLength={32}
            placeholder="Tenno"
            autoComplete="nickname"
            aria-describedby="settings-display-name-help"
          />
          <Button
            type="submit"
            variant={canSave ? 'primary' : 'secondary'}
            icon={
              !dirty && nameSaved ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )
            }
            disabled={!canSave}
            className="w-full sm:w-auto"
          >
            {!dirty && nameSaved ? 'Enregistré' : 'Enregistrer'}
          </Button>
        </div>
        <p id="settings-display-name-help" className="text-[11px] leading-relaxed text-slate-400">
          Utilisé pour vous accueillir sur le tableau de bord. 32 caractères maximum, conservé uniquement sur cet appareil.
        </p>
        {!dirty && nameSaved && (
          <InlineFeedback tone="ok" className="!mt-2">
            Nom affiché mis à jour.
          </InlineFeedback>
        )}
      </form>

      <div className="hairline" aria-hidden="true" />

      <SettingRow
        label="Plateforme"
        description="Serveur Warframe interrogé pour le worldstate et les cycles."
        htmlFor="settings-platform"
      >
        <Select
          id="settings-platform"
          value={platform}
          onChange={(event) => setPlatform(event.target.value as Platform)}
          className="w-full"
        >
          {PLATFORM_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </SettingRow>

      <SettingRow
        label="Langue des données de jeu"
        description="Worldstate, arsenal et marché. L’interface TennoAtlas reste en français."
        htmlFor="settings-language"
      >
        <Select
          id="settings-language"
          value={language}
          onChange={(event) => setLanguage(event.target.value as Language)}
          className="w-full"
        >
          {LANGUAGE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </SettingRow>

      <SettingRow
        label="Rafraîchissement automatique"
        description="Intervalle de mise à jour du monde en direct et des fissures."
        htmlFor="settings-refresh"
      >
        <Select
          id="settings-refresh"
          value={refreshSeconds}
          onChange={(event) => setRefreshSeconds(Number(event.target.value))}
          className="w-full"
        >
          {refreshOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </SettingRow>
    </SettingsCard>
  );
}

function AboutCard() {
  const links = [
    { label: 'API Warframe Market', url: 'https://docs.warframe.market/' },
    { label: 'API WarframeStatus', url: 'https://docs.warframestat.us/' },
  ];

  return (
    <SettingsCard
      icon={<Info className="h-5 w-5" aria-hidden="true" />}
      title="À propos de TennoAtlas"
      description="Compagnon de bureau communautaire pour Warframe, pensé pour aller vite sans toucher au jeu."
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone="gold">Version 0.0.2</Badge>
        <Badge tone="neutral">Tauri 2 · Rust</Badge>
        <Badge tone="neutral">React 19 · TypeScript</Badge>
        <Badge tone="neutral">API publiques</Badge>
      </div>

      <p className="text-xs leading-relaxed text-slate-400">
        TennoAtlas réunit le monde en direct, les fissures, le marché, l’arsenal, l’inventaire, la forge et la progression
        dans une seule interface. Il s’appuie uniquement sur des API publiques et communautaires : WarframeStatus / WFCD et
        Warframe Market.
      </p>

      <ul className="space-y-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
        <li className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-300">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-mint-300" aria-hidden="true" />
          <span>Aucune lecture de la mémoire du jeu, aucune injection et aucune automatisation d’action en jeu.</span>
        </li>
        <li className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-300">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-mint-300" aria-hidden="true" />
          <span>
            La superposition est une fenêtre transparente toujours au premier plan : elle ne modifie pas Warframe et peut être
            masquée par le plein écran exclusif.
          </span>
        </li>
        <li className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-300">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-mint-300" aria-hidden="true" />
          <span>
            Projet non officiel, non affilié à Digital Extremes ou Warframe Market. Warframe et ses contenus appartiennent à
            Digital Extremes.
          </span>
        </li>
      </ul>

      <div className="flex flex-wrap gap-1.5">
        {links.map((link) => (
          <Button
            key={link.url}
            size="sm"
            variant="ghost"
            icon={<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void openExternal(link.url)}
          >
            {link.label}
          </Button>
        ))}
      </div>
    </SettingsCard>
  );
}

export default function SettingsPage() {
  return (
    <div className="space-y-5">
      <div className="grid items-start gap-5 min-[1400px]:grid-cols-2">
        <ProfileCard />
        <OverlaySettingsCard />
      </div>

      <ApiHealthCard />

      <div className="grid items-start gap-5 min-[1400px]:grid-cols-2">
        <DataCard />
        <AboutCard />
      </div>
    </div>
  );
}
