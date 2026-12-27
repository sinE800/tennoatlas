import type { FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Coins,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  Package,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { Badge, Button, Card, Input } from '@/components/ui';
import { openExternal } from '@/lib/desktop';
import { cn } from '@/lib/utils';

export interface RelicConnectPanelProps {
  tokenInput: string;
  onTokenChange: (value: string) => void;
  remember: boolean;
  onRememberChange: (value: boolean) => void;
  showToken: boolean;
  onToggleShowToken: () => void;
  importing: boolean;
  error: string | null;
  onSubmit: () => void;
  onDemo: () => void;
}

const STEPS = [
  {
    title: 'Ouvrez l’onglet Stats d’AlecaFrame',
    description: 'Dans l’application AlecaFrame, rendez-vous dans l’onglet « Stats ».',
  },
  {
    title: 'Créez un lien public « relics »',
    description: 'Choisissez « Create Public Link », cochez uniquement « relics » (reliques), puis générez le jeton.',
  },
  {
    title: 'Collez le jeton et importez',
    description: 'Le jeton est en lecture seule. Vous pouvez le révoquer à tout moment depuis AlecaFrame.',
  },
];

const BENEFITS = [
  {
    icon: <Package className="h-4 w-4" aria-hidden="true" />,
    title: 'Inventaire classé',
    description: 'Par palier et par raffinement, avec recherche et filtres instantanés.',
    tone: 'border-gold-400/25 bg-gold-400/10 text-gold-300',
  },
  {
    icon: <Coins className="h-4 w-4" aria-hidden="true" />,
    title: 'Valeur attendue en ducats',
    description: 'Estimation par relique et pour tout votre stock, à partir des chances et des ducats du marché.',
    tone: 'border-mint-400/25 bg-mint-400/10 text-mint-300',
  },
  {
    icon: <Target className="h-4 w-4" aria-hidden="true" />,
    title: 'Butins détaillés',
    description: 'Chances de chaque récompense et comparaison des quatre raffinements.',
    tone: 'border-ice-400/25 bg-ice-400/10 text-ice-300',
  },
];

export function RelicConnectPanel({
  tokenInput,
  onTokenChange,
  remember,
  onRememberChange,
  showToken,
  onToggleShowToken,
  importing,
  error,
  onSubmit,
  onDemo,
}: RelicConnectPanelProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1.12fr_0.88fr]">
      {/* Formulaire principal */}
      <Card className="relative overflow-hidden p-0" padded={false}>
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_100%_0%,rgba(229,183,108,0.16),transparent_58%),radial-gradient(90%_80%_at_0%_100%,rgba(103,214,255,0.10),transparent_55%)]"
          aria-hidden="true"
        />
        <div className="bg-grid-faint pointer-events-none absolute inset-0 opacity-30" aria-hidden="true" />
        <div className="relative p-6 sm:p-7">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="gold" icon={<KeyRound className="h-3 w-3" aria-hidden="true" />}>
              Intégration AlecaFrame
            </Badge>
            <Badge tone="neutral" icon={<ShieldCheck className="h-3 w-3" aria-hidden="true" />}>
              API publique · lecture seule
            </Badge>
          </div>

          <h2 className="mt-4 max-w-lg font-display text-2xl font-semibold leading-tight tracking-tight text-slate-50 sm:text-[1.75rem]">
            Vos reliques, <span className="text-gradient-gold">analysées en ducats.</span>
          </h2>
          <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-slate-400">
            Importez votre inventaire de reliques depuis un jeton public AlecaFrame. TennoScope calcule ensuite la valeur
            attendue en ducats et détaille les butins de chaque relique, sans lire la mémoire du jeu.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="aleca-relic-token" className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-slate-200">
                <span>Jeton public AlecaFrame</span>
                <span className="text-[10px] font-normal text-slate-500">Accès « relics » requis</span>
              </label>
              <div className="relative">
                <Input
                  id="aleca-relic-token"
                  type={showToken ? 'text' : 'password'}
                  value={tokenInput}
                  onChange={(event) => onTokenChange(event.target.value)}
                  placeholder="Collez votre jeton public ici…"
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  aria-describedby="aleca-relic-token-help"
                  invalid={Boolean(error)}
                  disabled={importing}
                  className="h-11 pr-11 font-mono text-xs tracking-tight"
                />
                <button
                  type="button"
                  onClick={onToggleShowToken}
                  aria-label={showToken ? 'Masquer le jeton' : 'Afficher le jeton'}
                  aria-pressed={showToken}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-slate-400 transition hover:text-slate-100"
                >
                  {showToken ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
              <label className="mt-2.5 flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-400">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => onRememberChange(event.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-white/20 bg-white/[0.05] accent-gold-400"
                />
                <span id="aleca-relic-token-help">
                  Se souvenir du jeton pour cette session (coché par défaut). Sans cette option, le jeton et l’inventaire restent
                  uniquement en mémoire et sont perdus en quittant la page.
                </span>
              </label>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-coral-400/25 bg-coral-400/[0.07] px-3.5 py-3 text-xs leading-relaxed text-coral-400"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={importing}
                icon={!importing ? <Download className="h-4 w-4" aria-hidden="true" /> : undefined}
                className="w-full sm:w-auto"
              >
                {importing ? 'Import en cours…' : 'Importer mon inventaire'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                icon={<FlaskConical className="h-4 w-4" aria-hidden="true" />}
                onClick={onDemo}
                disabled={importing}
                className="w-full sm:w-auto"
              >
                Essayer avec un exemple
              </Button>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              L’exemple utilise des données fictives clairement signalées « Démo ». Votre jeton n’est jamais journalisé ni envoyé
              ailleurs qu’à l’API AlecaFrame.
            </p>
          </form>
        </div>
      </Card>

      {/* Colonne latérale : mode d'emploi + bénéfices */}
      <div className="space-y-4">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="label-caps">Mode d’emploi</p>
            <span className="font-mono text-[10px] text-slate-600">3 étapes</span>
          </div>
          <h3 className="mt-1.5 font-display text-base font-semibold text-slate-50">Obtenir votre jeton public</h3>
          <ol className="mt-4 space-y-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-gold-400/25 bg-gold-400/10 font-mono text-[11px] font-semibold text-gold-300">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-snug text-slate-100">{step.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">{step.description}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-4">
            <Button
              size="sm"
              variant="outline"
              icon={<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => void openExternal('https://docs.alecaframe.com/api.html')}
            >
              Documentation AlecaFrame
            </Button>
            <span className="text-[11px] text-slate-500">Jeton révocable à tout moment.</span>
          </div>
        </Card>

        <Card className="p-5" soft>
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-gold-400" aria-hidden="true" />
            <p className="label-caps">Ce que TennoScope calcule</p>
          </div>
          <ul className="mt-3.5 space-y-3.5">
            {BENEFITS.map((benefit) => (
              <li key={benefit.title} className="flex gap-3">
                <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border', benefit.tone)}>
                  {benefit.icon}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-snug text-slate-100">{benefit.title}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{benefit.description}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-white/[0.06] bg-black/15 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
            <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-400/70" aria-hidden="true" />
            <span>Les tables de butins WFCD et le catalogue Market ne sont chargés qu’après l’import, pour économiser votre connexion.</span>
          </div>
        </Card>
      </div>
    </div>
  );
}
