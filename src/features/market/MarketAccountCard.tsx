import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  UserRound,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ImageWithFallback,
  Input,
  Skeleton,
} from '@/components/ui';
import { openExternal } from '@/lib/desktop';
import type { MarketOrder, MarketProfile } from '@/lib/types';
import {
  cn,
  formatNumber,
  marketItemIcon,
  marketItemName,
  safeErrorMessage,
} from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import {
  closeMarketOrder,
  deleteMarketOrder,
  fetchMarketMe,
  fetchMyMarketOrders,
  signInMarket,
  signOutMarket,
} from './marketAuth';
import { useMarketCatalog } from './marketApi';

export interface MarketAccountCardProps {
  onNotify: (message: string, tone?: 'success' | 'error') => void;
  className?: string;
}

const FALLBACK_NAME = 'Compte Warframe Market';
const MY_ORDERS_KEY = ['market', 'my-orders'] as const;

function isSessionExpiredMessage(message: string): boolean {
  return /expir[ée]e|reconnectez-vous/i.test(message);
}

function profileStatus(status?: string): { label: string; tone: 'mint' | 'ice' } | null {
  if (status === 'ingame') return { label: 'En jeu', tone: 'mint' };
  if (status === 'online') return { label: 'En ligne', tone: 'ice' };
  return null;
}

/**
 * Compte Warframe Market : connexion (email + mot de passe), profil et annonces du joueur.
 * Le mot de passe n'est jamais conservé : seul le jeton de session renvoyé par Warframe Market reste local.
 */
export function MarketAccountCard({ onNotify, className }: MarketAccountCardProps) {
  const language = useAppStore((state) => state.language);
  const marketSession = useAppStore((state) => state.marketSession);
  const setMarketSession = useAppStore((state) => state.setMarketSession);
  const queryClient = useQueryClient();
  const emailId = useId();
  const passwordId = useId();

  const token = marketSession?.token ?? null;
  const user = marketSession?.user ?? null;
  const loggedIn = Boolean(token && user);
  const pseudo = user?.ingameName?.trim() || '';
  const needsProfile =
    loggedIn && Boolean(token) && (!pseudo || pseudo === FALLBACK_NAME);

  const [formOpen, setFormOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [ordersOpen, setOrdersOpen] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  // Profil : complète le pseudo si la connexion a réussi sans profil complet.
  const profileQuery = useQuery<MarketProfile, Error>({
    queryKey: ['market', 'me', token ?? ''],
    queryFn: () => fetchMarketMe(token ?? ''),
    enabled: needsProfile,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  useEffect(() => {
    if (!needsProfile || !token || !profileQuery.data) return;
    setMarketSession({ token, user: profileQuery.data });
    // Une seule mise à jour : la session change ensuite et désactive `needsProfile`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileQuery.data, needsProfile, token]);

  const catalogQuery = useMarketCatalog(loggedIn);
  const catalog = catalogQuery.data ?? [];
  const byId = useMemo(() => new Map(catalog.map((item) => [item.id, item])), [catalog]);

  const ordersQuery = useQuery<MarketOrder[], Error>({
    queryKey: [...MY_ORDERS_KEY, token ?? ''],
    queryFn: () => fetchMyMarketOrders(token ?? ''),
    enabled: loggedIn && ordersOpen,
    staleTime: 0,
    retry: false,
  });

  const resetSessionUi = () => {
    setOrdersOpen(false);
    setActionError(null);
    setConfirmDeleteId(null);
    setPendingId(null);
    setSessionExpired(false);
  };

  const handleSignOut = async () => {
    const currentToken = token;
    setMarketSession(null);
    resetSessionUi();
    queryClient.removeQueries({ queryKey: [...MY_ORDERS_KEY] });
    if (currentToken) await signOutMarket(currentToken);
    onNotify('Déconnecté de Warframe Market.');
  };

  const handleReconnect = async () => {
    const currentToken = token;
    setMarketSession(null);
    resetSessionUi();
    queryClient.removeQueries({ queryKey: [...MY_ORDERS_KEY] });
    setFormError(null);
    setFormOpen(true);
    if (currentToken) await signOutMarket(currentToken);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setFormError(null);
    setSubmitting(true);
    try {
      const result = await signInMarket(email, password);
      let profile = result.user;
      if (!profile) {
        try {
          profile = await fetchMarketMe(result.token);
        } catch {
          profile = null;
        }
      }
      const nextUser: MarketProfile = profile ?? { ingameName: FALLBACK_NAME };
      setMarketSession({ token: result.token, user: nextUser });
      setEmail('');
      setPassword('');
      setShowPassword(false);
      setFormOpen(false);
      setSessionExpired(false);
      setActionError(null);
      onNotify(`Connecté à Warframe Market : ${nextUser.ingameName}.`);
    } catch (error) {
      setPassword('');
      setFormError(safeErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseOrder = async (order: MarketOrder) => {
    if (!token || pendingId) return;
    setActionError(null);
    setPendingId(order.id);
    try {
      await closeMarketOrder(token, order.id, order.quantity);
      await queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY });
      setConfirmDeleteId(null);
      onNotify(
        order.type === 'sell'
          ? `Annonce clôturée : ${formatNumber(order.quantity)} × ${formatNumber(order.platinum)} p.`
          : `Annonce d’achat clôturée : ${formatNumber(order.platinum)} p.`,
      );
    } catch (error) {
      const message = safeErrorMessage(error);
      if (isSessionExpiredMessage(message)) setSessionExpired(true);
      setActionError(message);
    } finally {
      setPendingId(null);
    }
  };

  const handleDeleteOrder = async (order: MarketOrder) => {
    if (!token || pendingId) return;
    if (confirmDeleteId !== order.id) {
      setConfirmDeleteId(order.id);
      return;
    }
    setActionError(null);
    setPendingId(order.id);
    try {
      await deleteMarketOrder(token, order.id);
      await queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY });
      setConfirmDeleteId(null);
      onNotify('Annonce supprimée.');
    } catch (error) {
      const message = safeErrorMessage(error);
      if (isSessionExpiredMessage(message)) setSessionExpired(true);
      setActionError(message);
    } finally {
      setPendingId(null);
    }
  };

  const status = profileStatus(user?.status);
  const ordersErrorMessage = ordersQuery.error ? safeErrorMessage(ordersQuery.error) : '';
  const orders = ordersQuery.data ?? [];
  const initial = (pseudo || 'T').charAt(0).toUpperCase();

  return (
    <Card
      padded={false}
      className={cn('overflow-hidden', className)}
      aria-label="Compte Warframe Market"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ice-400/20 bg-ice-400/[0.08] text-ice-300">
            <UserRound className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-slate-100">Compte Warframe Market</h3>
            <p className="mt-0.5 truncate text-[11px] text-slate-400">
              {loggedIn
                ? 'Vos annonces et votre profil, sans quitter TennoAtlas.'
                : 'Suivez vos annonces et publiez vos offres.'}
            </p>
          </div>
        </div>
        {loggedIn ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={ordersOpen ? 'outline' : 'secondary'}
              aria-expanded={ordersOpen}
              aria-controls={`${emailId}-orders`}
              icon={<ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => {
                setOrdersOpen((value) => !value);
                setConfirmDeleteId(null);
                setActionError(null);
              }}
            >
              Mes annonces
              <ChevronDown
                className={cn('h-3.5 w-3.5 transition-transform', ordersOpen && 'rotate-180')}
                aria-hidden="true"
              />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => void handleSignOut()}
            >
              Se déconnecter
            </Button>
          </div>
        ) : (
          <Button
            size="sm"
            variant={formOpen ? 'secondary' : 'primary'}
            aria-expanded={formOpen}
            aria-controls={`${emailId}-form`}
            icon={formOpen ? undefined : <LogIn className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => {
              setFormOpen((value) => !value);
              setFormError(null);
            }}
          >
            {formOpen ? 'Fermer' : 'Se connecter'}
          </Button>
        )}
      </header>

      {!loggedIn ? (
        <div className="px-5 py-4">
          {sessionExpired && (
            <div className="mb-3 flex items-start gap-2.5 rounded-xl border border-coral-400/25 bg-coral-400/[0.07] px-3.5 py-2.5 text-xs text-slate-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-coral-400" aria-hidden="true" />
              <p>Votre session Warframe Market a expiré. Reconnectez-vous pour retrouver vos annonces.</p>
            </div>
          )}
          {formOpen ? (
            <form id={`${emailId}-form`} onSubmit={(event) => void handleSubmit(event)} className="space-y-3.5" noValidate>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor={emailId} className="block text-xs font-medium text-slate-300">
                    Email du compte Warframe Market
                  </label>
                  <Input
                    id={emailId}
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="pseudo@exemple.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    invalid={Boolean(formError)}
                    disabled={submitting}
                    spellCheck={false}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor={passwordId} className="block text-xs font-medium text-slate-300">
                    Mot de passe
                  </label>
                  <div className="relative">
                    <Input
                      id={passwordId}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Mot de passe Warframe Market"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      invalid={Boolean(formError)}
                      disabled={submitting}
                      className="pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      aria-pressed={showPassword}
                      className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-coral-400/25 bg-coral-400/[0.07] px-3.5 py-2.5 text-xs text-slate-200"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-coral-400" aria-hidden="true" />
                  <p className="leading-relaxed">{formError}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  loading={submitting}
                  icon={<KeyRound className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  {submitting ? 'Connexion…' : 'Se connecter'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={submitting}
                  onClick={() => {
                    setFormOpen(false);
                    setFormError(null);
                    setPassword('');
                    setShowPassword(false);
                  }}
                >
                  Annuler
                </Button>
                {submitting && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400" role="status">
                    <Loader2 className="h-3 w-3 animate-spin text-ice-400" aria-hidden="true" />
                    Vérification auprès de Warframe Market…
                  </span>
                )}
              </div>

              <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-400">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-400" aria-hidden="true" />
                <span>
                  Vos identifiants partent uniquement vers <span className="text-slate-400">api.warframe.market</span>.
                  Le mot de passe n’est jamais enregistré. Seul le jeton de session reste stocké localement sur cet
                  appareil. Les comptes créés via Steam ou Discord doivent d’abord ajouter un mot de passe dans les
                  paramètres Warframe Market.
                </span>
              </p>
            </form>
          ) : (
            <p className="max-w-3xl text-xs leading-relaxed text-slate-400">
              Connectez-vous pour suivre vos annonces, publier vos offres et gérer vos ventes depuis cet onglet. Le
              mot de passe n’est jamais enregistré ; seul le jeton de session reste sur cet appareil.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 px-5 py-4">
            <ImageWithFallback
              src={user?.avatar ?? undefined}
              alt={pseudo || 'Avatar Warframe Market'}
              className="h-11 w-11 shrink-0 rounded-xl border border-white/10 object-cover"
              fallbackClassName="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gold-400/25 bg-gold-400/10 font-display text-base font-semibold text-gold-200"
              fallback={initial}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className="font-display text-sm font-semibold text-slate-100" title={pseudo}>
                  {pseudo || FALLBACK_NAME}
                </p>
                {status && (
                  <Badge tone={status.tone} dot>
                    {status.label}
                  </Badge>
                )}
                {needsProfile && profileQuery.isFetching && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    Profil…
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                {typeof user?.reputation === 'number' && (
                  <span title="Réputation Warframe Market">Réputation {formatNumber(user.reputation)}</span>
                )}
                {user?.platform && <span className="uppercase">{user.platform}</span>}
                {user?.slug && (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 font-medium text-ice-300 transition-colors hover:text-ice-200"
                    onClick={() => {
                      void openExternal(`https://warframe.market/profile/${encodeURIComponent(user.slug ?? '')}`);
                    }}
                  >
                    Profil Warframe Market
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
            {needsProfile && profileQuery.isError && (
              <Button
                size="sm"
                variant="ghost"
                icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => void profileQuery.refetch()}
              >
                Recharger le profil
              </Button>
            )}
          </div>

          {ordersOpen && (
            <div id={`${emailId}-orders`} className="border-t border-white/[0.06] px-5 py-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-display text-sm font-semibold text-slate-100">Mes annonces</h4>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {ordersQuery.data
                      ? `${formatNumber(orders.length)} annonce${orders.length > 1 ? 's' : ''} sur votre compte`
                      : 'Chargement de vos annonces Warframe Market…'}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  loading={ordersQuery.isFetching}
                  icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => void ordersQuery.refetch()}
                >
                  Actualiser
                </Button>
              </div>

              {sessionExpired && (
                <div
                  role="alert"
                  className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-coral-400/25 bg-coral-400/[0.07] px-3.5 py-2.5 text-xs text-slate-200"
                >
                  <span className="inline-flex items-center gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-coral-400" aria-hidden="true" />
                    Session Warframe Market expirée. Reconnectez-vous pour gérer vos annonces.
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => void handleReconnect()}>
                    Se reconnecter
                  </Button>
                </div>
              )}

              {actionError && !sessionExpired && (
                <div
                  role="alert"
                  className="mb-3 flex items-start gap-2.5 rounded-xl border border-coral-400/25 bg-coral-400/[0.07] px-3.5 py-2.5 text-xs text-slate-200"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-coral-400" aria-hidden="true" />
                  <p className="leading-relaxed">{actionError}</p>
                </div>
              )}

              {ordersQuery.isPending ? (
                <div className="space-y-2" aria-hidden="true">
                  {[0, 1, 2].map((index) => (
                    <Skeleton key={index} className="h-[58px] w-full rounded-xl" />
                  ))}
                </div>
              ) : ordersQuery.isError ? (
                isSessionExpiredMessage(ordersErrorMessage) || sessionExpired ? (
                  <div className="flex flex-col items-start gap-2 rounded-xl border border-coral-400/20 bg-coral-400/[0.05] px-4 py-3 text-xs text-slate-200 sm:flex-row sm:items-center sm:justify-between">
                    <span className="inline-flex items-center gap-2">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-coral-400" aria-hidden="true" />
                      {ordersErrorMessage || 'Session Warframe Market expirée.'}
                    </span>
                    <Button size="sm" variant="secondary" onClick={() => void handleReconnect()}>
                      Se reconnecter
                    </Button>
                  </div>
                ) : (
                  <ErrorState
                    compact
                    title="Annonces indisponibles"
                    message={ordersErrorMessage || 'Impossible de charger vos annonces pour le moment.'}
                    onRetry={() => void ordersQuery.refetch()}
                  />
                )
              ) : orders.length === 0 ? (
                <EmptyState
                  compact
                  icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
                  title="Aucune annonce"
                  description="Publiez une offre depuis la fiche d’un objet du marché : elle apparaîtra ici."
                />
              ) : (
                <ul className="scroll-thin max-h-[340px] space-y-1.5 overflow-y-auto pr-0.5" aria-label="Vos annonces Warframe Market">
                  {orders.map((order) => {
                    const catalogItem = order.itemId ? byId.get(order.itemId) : undefined;
                    const itemName = catalogItem
                      ? marketItemName(catalogItem, language)
                      : order.itemId || 'Objet inconnu';
                    const icon = marketItemIcon(catalogItem, language);
                    const isSell = order.type === 'sell';
                    const busy = pendingId === order.id;
                    const confirming = confirmDeleteId === order.id;
                    const otherBusy = pendingId !== null && !busy;
                    return (
                      <li
                        key={order.id}
                        className="flex flex-wrap items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.07] bg-black/25">
                          <ImageWithFallback
                            src={icon}
                            alt=""
                            className="h-full w-full object-contain p-1"
                            fallback={<ShoppingBag className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />}
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={isSell ? 'gold' : 'ice'}>{isSell ? 'Vente' : 'Achat'}</Badge>
                            <p className="truncate text-xs font-medium text-slate-100" title={itemName}>
                              {itemName}
                            </p>
                            {order.visible === false && <Badge tone="neutral">Masquée</Badge>}
                          </div>
                          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] text-slate-400">
                            <span className={isSell ? 'text-gold-300' : 'text-ice-300'}>
                              {formatNumber(order.platinum)} p
                            </span>
                            <span className="text-slate-400" aria-hidden="true">
                              ·
                            </span>
                            <span>×{formatNumber(order.quantity)}</span>
                            {typeof order.rank === 'number' && (
                              <>
                                <span className="text-slate-400" aria-hidden="true">
                                  ·
                                </span>
                                <span>Rang {order.rank}</span>
                              </>
                            )}
                            {typeof order.perTrade === 'number' && order.perTrade > 0 && (
                              <>
                                <span className="text-slate-400" aria-hidden="true">
                                  ·
                                </span>
                                <span>Par échange {order.perTrade}</span>
                              </>
                            )}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busy && !confirming}
                            disabled={otherBusy && !busy}
                            icon={<Check className="h-3.5 w-3.5" aria-hidden="true" />}
                            title={
                              isSell
                                ? 'Clôturer cette annonce de vente (objet vendu)'
                                : 'Clôturer cette annonce d’achat'
                            }
                            onClick={() => void handleCloseOrder(order)}
                          >
                            {isSell ? 'Vendue' : 'Clôturer'}
                          </Button>
                          <Button
                            size="sm"
                            variant={confirming ? 'danger' : 'ghost'}
                            disabled={otherBusy && !busy}
                            loading={busy && confirming}
                            icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                            title={confirming ? 'Cliquez à nouveau pour confirmer la suppression' : 'Supprimer l’annonce'}
                            onClick={() => void handleDeleteOrder(order)}
                          >
                            {confirming ? 'Confirmer' : 'Supprimer'}
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </Card>
  );
}

export default MarketAccountCard;
