import { CommonModule, formatDate } from '@angular/common';
import { Component, computed, effect, HostListener, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonItemOption,
  IonItemOptions,
  IonItemSliding,
  IonList,
  IonButtons,
  IonModal,
  IonSelect,
  IonSelectOption,
  IonSkeletonText,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import {
  arrowDownOutline,
  cartOutline,
  eyeOffOutline,
  eyeOutline,
  fastFoodOutline,
  gameControllerOutline,
  heartOutline,
  homeOutline,
  swapHorizontalOutline,
  carOutline,
  closeOutline,
  createOutline,
  openOutline,
  star,
  starOutline,
  trashOutline,
  walletOutline,
} from 'ionicons/icons';

import type { Account, AccountType } from '../core/models/account.model';
import { localMonth, movementMonth } from '../core/models/calendar-month';
import { isCopAmount, pesosToCents } from '../core/models/currency';
import type { Transaction } from '../core/models/transaction.model';
import { AppearanceService } from '../core/services/appearance.service';
import {
  BankAlertsService,
  mayBeFromDavivienda,
  suggestNequiToNu,
  type BankDraft,
} from '../core/services/bank-alerts.service';
import { BudgetService } from '../core/services/budget.service';
import type { MonthlyBudget } from '../core/services/budget.service';
import { DiagnosticPreferencesService } from '../core/services/diagnostic-preferences.service';
import { ExpenseFavoriteService } from '../core/services/expense-favorite.service';
import type { ExpenseFavorite } from '../core/services/expense-favorite.service';
import { MovementFeedbackService } from '../core/services/movement-feedback.service';
import type { MovementFeedback } from '../core/services/movement-feedback.service';
import { OnboardingService } from '../core/services/onboarding.service';
import { QuickMovementService } from '../core/services/quick-movement.service';
import { RecurringMovementService } from '../core/services/recurring-movement.service';
import { parseReceipt, SharedReceiptService } from '../core/services/shared-receipt.service';
import type { MovementType } from '../core/services/transaction.service';
import { FinanceStore } from '../core/store/finance.store';
import { IosDatetimeFieldComponent } from '../ui/ios-datetime-field.component';

const EMPTY_FILTERS = {
  description: '',
  accountId: '',
  categoryId: '',
  type: '',
  from: '',
  to: '',
};
const HISTORY_PAGE_SIZE = 16;

function normalizeSearch(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

@Component({
  selector: 'app-tab1',
  templateUrl: './tab1.page.html',
  styleUrls: ['./tab1.page.scss', './tab1.home.scss', './tab1.history-filters.scss'],
  standalone: true,
  imports: [
    IosDatetimeFieldComponent,
    CommonModule,
    FormsModule,
    IonButton,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonItemOption,
    IonItemOptions,
    IonItemSliding,
    IonList,
    IonButtons,
    IonModal,
    IonSelect,
    IonSelectOption,
    IonSkeletonText,
    IonTitle,
    IonToolbar,
    RouterLink,
  ],
})
export class Tab1Page implements OnInit {
  private readonly finance = inject(FinanceStore);
  private readonly recurring = inject(RecurringMovementService);
  private readonly budgetService = inject(BudgetService);
  private readonly favoriteService = inject(ExpenseFavoriteService);
  private readonly feedback = inject(MovementFeedbackService);
  readonly sharedReceipt = inject(SharedReceiptService);
  readonly bankAlerts = inject(BankAlertsService);
  readonly diagnostics = inject(DiagnosticPreferencesService);
  readonly guide = inject(OnboardingService);
  private readonly dialogClosing = signal(false);
  readonly pendingReceipt = this.sharedReceipt.receipt;
  private readonly budgets = signal<MonthlyBudget[]>([]);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly query = this.route
    ? toSignal(this.route.queryParamMap, {
        initialValue: this.route.snapshot.queryParamMap,
      })
    : null;
  readonly historyOnly = this.route?.snapshot.data['historyOnly'] === true;
  readonly focusedMovementId = computed(() => (this.historyOnly ? this.query?.()?.get('movement') : null));
  private pendingFeedback: MovementFeedback | null = null;
  readonly dialog = signal<'movement' | 'account' | 'favorite' | null>(null);
  readonly favorites = this.favoriteService.favorites;
  readonly favoriteIds = computed(() => new Set(this.favorites().map((item) => item.id)));
  readonly pendingRecurring = signal(0);
  readonly appearance = inject(AppearanceService);
  readonly eyeIcon = eyeOutline;
  readonly brandIcon = walletOutline;
  readonly eyeOffIcon = eyeOffOutline;
  readonly editIcon = createOutline;
  readonly deleteIcon = trashOutline;
  readonly starIcon = star;
  readonly starOutlineIcon = starOutline;
  readonly closeIcon = closeOutline;

  // Estado reactivo
  readonly accounts = this.finance.accounts;
  readonly transactions = this.finance.transactions;
  readonly bankDrafts = computed(() => {
    const saved = new Set(this.transactions().map((movement) => movement.id));
    return this.bankAlerts.drafts().filter((draft) => !saved.has(draft.id));
  });
  private readonly separatedTransfers = signal(new Set<string>());
  readonly suggestedTransfers = computed(() => {
    const suggestions = suggestNequiToNu(this.bankDrafts());
    for (const id of this.separatedTransfers()) suggestions.delete(id);
    return suggestions;
  });
  readonly bankReviewRows = computed(() => {
    const suggestions = this.suggestedTransfers();
    const groupedOutgoing = new Set(Array.from(suggestions.values(), (draft) => draft.id));
    return this.bankDrafts().filter((draft) => !groupedOutgoing.has(draft.id));
  });
  readonly bankReviewGroups = computed(() => {
    const groups = new Map<string, BankDraft[]>();
    for (const draft of this.bankReviewRows()) {
      const day = formatDate(draft.postedAt, 'yyyy-MM-dd', 'en-US');
      const group = groups.get(day) ?? [];
      group.push(draft);
      groups.set(day, group);
    }
    return Array.from(groups, ([day, drafts]) => ({ day, drafts }));
  });
  readonly transferDestinations = computed(() => {
    const destinations = new Map<string, string>();
    for (const movement of this.transactions()) {
      if (movement.type === 'transfer_in' && movement.transferId) {
        destinations.set(movement.transferId, movement.accountId);
      }
    }
    return destinations;
  });
  readonly history = computed(() => {
    const pairedTransfers = new Set(
      this.transactions()
        .filter((movement) => movement.type === 'transfer_out')
        .map((movement) => movement.transferId),
    );
    return this.transactions().filter(
      (movement) =>
        movement.type !== 'transfer_in' || !movement.transferId || !pairedTransfers.has(movement.transferId),
    );
  });
  readonly filters = signal(EMPTY_FILTERS);
  private readonly historyLimit = signal(HISTORY_PAGE_SIZE);
  readonly hasFilters = computed(() => Object.values(this.filters()).some((value) => value.trim()));
  readonly activeFilterCount = computed(() => {
    const { accountId, categoryId, type, from, to } = this.filters();
    return [accountId, categoryId, type, from || to].filter(Boolean).length;
  });
  readonly invalidDateRange = computed(() => {
    const { from, to } = this.filters();
    return !!from && !!to && from > to;
  });
  readonly filteredHistory = computed(() => {
    const { description, accountId, categoryId, type, from, to } = this.filters();
    if (this.invalidDateRange()) return [];
    const query = normalizeSearch(description);
    return this.history().filter((movement) => {
      const isTransfer = movement.type === 'transfer_out' || movement.type === 'transfer_in';
      const destinationId =
        movement.type === 'transfer_out' && movement.transferId
          ? this.transferDestinations().get(movement.transferId)
          : undefined;
      if (accountId && accountId !== movement.accountId && accountId !== destinationId) return false;
      if (type && type !== (isTransfer ? 'transfer' : movement.type)) return false;
      if (categoryId && categoryId !== (movement.categoryId ?? 'uncategorized')) return false;
      if (query && !normalizeSearch(movement.description).includes(query)) return false;
      if (from || to) {
        const date = formatDate(movement.date, 'yyyy-MM-dd', 'en-US');
        if ((from && date < from) || (to && date > to)) return false;
      }
      return true;
    });
  });
  readonly visibleHistory = computed(() => {
    const id = this.focusedMovementId();
    if (id) return this.history().filter((movement) => movement.id === id);
    return this.historyOnly ? this.filteredHistory().slice(0, this.historyLimit()) : this.history().slice(0, 5);
  });
  readonly hasMoreHistory = computed(
    () => this.historyOnly && !this.focusedMovementId() && this.filteredHistory().length > this.historyLimit(),
  );
  private readonly historyDate = new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  readonly historyGroups = computed(() => {
    const groups = new Map<string, Transaction[]>();
    for (const movement of this.visibleHistory()) {
      const day = this.historyOnly ? formatDate(movement.date, 'yyyy-MM-dd', 'en-US') : '';
      const list = groups.get(day) ?? [];
      list.push(movement);
      groups.set(day, list);
    }
    return Array.from(groups, ([day, movements]) => ({
      day,
      movements,
      label: day ? this.historyDate.format(new Date(day + 'T12:00:00')) : '',
    }));
  });
  readonly sheetBreakpoints = [0, 0.92, 1];
  readonly quickSheetBreakpoints = [0, 0.72, 1];
  readonly openFormIcon = openOutline;
  readonly categories = this.finance.categories;
  readonly categoryNames = this.finance.categoryNames;
  readonly loading = this.finance.loading;
  readonly launchViewReady = signal(false);
  readonly totalBalance = this.finance.totalBalance;
  private readonly currentMonth = signal(localMonth(new Date()));
  readonly monthlyTotals = computed(() => {
    const month = this.currentMonth();
    let income = 0;
    let expenses = 0;
    for (const movement of this.transactions()) {
      if (movementMonth(movement.date) !== month) continue;
      if (movement.type === 'income') income += pesosToCents(movement.amount);
      if (movement.type === 'expense') expenses += pesosToCents(movement.amount);
    }
    return { income: income / 100, expenses: expenses / 100 };
  });
  readonly quickMovement = inject(QuickMovementService);

  readonly saving = signal(false);
  readonly error = signal('');

  // Formulario de cuentas
  name = '';
  type: AccountType = 'wallet';
  openingBalance: number | null = null;
  accountToAdjust: Account | null = null;

  // Formulario de movimientos
  selectedAccountId = '';
  movementType: MovementType | 'transfer' = 'expense';
  destinationAccountId = '';
  movementCategoryId = '';
  movementAmount: number | null = null;
  movementDescription = '';
  movementDate = '';
  movementTime = '';
  private sharedImageReview = false;
  receiptDestinationAccountId = '';
  receiptIncomingId = '';
  receiptReview = false;
  receiptHint = '';
  receiptOcrText: string | null = null;
  bankDraft: BankDraft | null = null;
  bankAccountId = '';
  private pairedBankDraft: BankDraft | null = null;
  editing: Transaction | null = null;

  constructor() {
    effect(() => {
      if (this.historyOnly || this.loading() || this.dialogClosing() || this.dialog()) return;
      const request = this.quickMovement.pending();
      if (!request) return;
      this.quickMovement.consume();
      if (request.draftId) void this.openIncomeNotice(request.draftId);
      else if (this.quickMovement.floating() && !this.accounts().length) this.openFullForm();
      else this.startMovement(request.type);
    });

    effect(() => {
      if (this.historyOnly || this.loading() || this.dialogClosing() || this.dialog()) return;
      const shared = this.sharedReceipt.receipt();
      if (shared === null || !this.accounts().length) return;
      const { text } = shared;
      this.sharedReceipt.clear();
      const receipt = parseReceipt(text);
      this.openNewMovement();
      this.receiptReview = true;
      this.sharedImageReview = true;
      this.receiptOcrText = text;
      this.movementType = receipt.type;
      this.movementAmount = receipt.amount;
      this.movementDate = receipt.date;
      this.movementTime = receipt.time ?? '';
      this.movementDescription = receipt.description;
      const bank = receipt.bank ?? 'Nequi';
      this.receiptDestinationAccountId = receipt.destinationBank ? this.accountForBank(receipt.destinationBank) : '';
      this.selectedAccountId = text && (!shared.pdf || bank === 'Davivienda') ? this.accountForBank(bank) : '';
      this.receiptHint = !text
        ? 'No se pudo leer este comprobante. Puedes completar los datos o cerrar la revisión.'
        : receipt.amount === null || !receipt.date
          ? 'Completa los datos que faltan antes de guardar.'
          : 'Revisa los datos del comprobante antes de guardar.';
    });
  }

  private async openIncomeNotice(id: string): Promise<void> {
    await this.bankAlerts.refresh();
    const draft = this.bankDrafts().find((item) => item.id === id && item.direction === 'income');
    if (draft && this.accounts().length) {
      this.reviewBankDraft(draft, this.suggestedTransfers().get(id));
    } else if (this.quickMovement.floating()) {
      this.openFullForm();
    } else {
      this.error.set(draft ? 'Crea una cuenta para registrar este ingreso.' : 'Este aviso ya no está pendiente.');
    }
  }

  useReceiptDestination(): void {
    if (!this.receiptReview || this.accounts().length < 2) return;
    this.changeMovementType('transfer');
    if (this.receiptDestinationAccountId && this.receiptDestinationAccountId !== this.selectedAccountId) {
      this.destinationAccountId = this.receiptDestinationAccountId;
    }
  }

  get receiptIncomingCandidates(): BankDraft[] {
    if (
      !this.sharedImageReview ||
      this.movementType !== 'transfer' ||
      this.destinationAccountId !== this.accountForBank('Nequi') ||
      !this.destinationAccountId ||
      !this.movementAmount ||
      !this.movementDate ||
      !this.movementTime
    )
      return [];
    const receiptAt = new Date(this.movementDate + 'T' + this.movementTime).getTime();
    return this.bankDrafts().filter(
      (draft) =>
        (draft.bank ?? 'Nequi') === 'Nequi' &&
        draft.direction === 'income' &&
        draft.amount === this.movementAmount &&
        Math.abs(draft.postedAt - receiptAt) <= 2 * 60 * 1000,
    );
  }

  get receiptCandidates(): BankDraft[] {
    if (
      !this.sharedImageReview ||
      this.bankDraft ||
      this.movementType !== 'expense' ||
      !this.movementDate ||
      !this.movementAmount ||
      !this.selectedAccountId ||
      this.selectedAccountId !== this.accountForBank('Nequi')
    )
      return [];
    const receiptAt = this.movementTime ? new Date(this.movementDate + 'T' + this.movementTime).getTime() : null;
    return this.bankDrafts().filter(
      (draft) =>
        (draft.bank ?? 'Nequi') === 'Nequi' &&
        draft.direction === 'expense' &&
        draft.amount === null &&
        formatDate(draft.postedAt, 'yyyy-MM-dd', 'en-US') === this.movementDate &&
        (receiptAt === null || Math.abs(draft.postedAt - receiptAt) <= 10 * 60 * 1000),
    );
  }

  linkReceiptToDraft(draft: BankDraft): void {
    if (!this.receiptCandidates.includes(draft)) return;
    this.bankDraft = draft;
    this.bankAccountId = this.selectedAccountId;
    this.movementTime ||= formatDate(draft.postedAt, 'HH:mm:ss', 'en-US');
    this.receiptHint = 'Comprobante vinculado al aviso. Confirma los datos para guardar un solo movimiento.';
  }
  favoriteName = '';
  private favoriteMovement: Transaction | null = null;

  private accountForBank(bank: 'Nequi' | 'Nu' | 'Davivienda'): string {
    const accounts = this.accounts().filter((account) =>
      account.name.toLowerCase().split(/\W+/).includes(bank.toLowerCase()),
    );
    return accounts.length === 1 ? accounts[0].id : '';
  }

  canSuggestDavivienda(draft: BankDraft): boolean {
    return this.accounts().length > 1 && mayBeFromDavivienda(draft, this.bankAlerts.daviviendaLoginAt());
  }

  reviewAccountName(accountId: string): string {
    return this.accounts().find((account) => account.id === accountId)?.name ?? 'Por elegir';
  }

  reviewFromDavivienda(draft: BankDraft): void {
    if (!this.canSuggestDavivienda(draft) || this.dialog()) return;
    this.reviewBankDraft(draft);
    if (this.bankDraft !== draft) return;
    this.changeMovementType('transfer');
    this.selectedAccountId = this.accountForBank('Davivienda');
    this.receiptHint = 'Abriste Davivienda poco antes del abono. Confirma si la plata salió de tu cuenta.';
  }

  reviewBankDraft(draft: BankDraft, pair?: BankDraft): void {
    if (this.loading() || this.saving() || this.dialogClosing() || this.dialog()) return;
    this.openNewMovement();
    this.bankDraft = draft;
    this.receiptReview = true;
    this.movementType = draft.direction;
    this.movementAmount = draft.amount;
    this.movementDescription = draft.description ?? '';
    this.movementDate = formatDate(draft.postedAt, 'yyyy-MM-dd', 'en-US');
    this.movementTime = draft.bank === 'Davivienda' ? '' : formatDate(draft.postedAt, 'HH:mm:ss', 'en-US');
    const bank = draft.bank ?? 'Nequi';
    this.bankAccountId = this.accountForBank(bank);
    this.selectedAccountId = this.bankAccountId;
    this.receiptHint =
      draft.amount === null
        ? 'El aviso no trae el importe. Busca el envío en Nequi a la hora indicada y comparte su captura con MyPocket.'
        : 'Aviso de ' + bank + '. Verifica la fecha y el tipo antes de guardar.';
    if (draft.displayedAmount) {
      this.receiptHint =
        draft.amount === null
          ? 'Davivienda mostró ' + draft.displayedAmount + '. Completa el importe antes de guardar.'
          : 'Revisa el importe y el tipo del movimiento de Davivienda.';
    }
    if (pair) {
      this.pairedBankDraft = pair;
      this.changeMovementType('transfer');
      this.selectedAccountId = this.accountForBank('Nequi');
      this.receiptHint =
        'Nequi reportó una salida y Nu una entrada por el mismo importe. Confirma si moviste plata entre tus cuentas.';
    }
  }

  changeMovementType(type: MovementType | 'transfer'): void {
    const previous = this.movementType;
    this.movementType = type;
    this.movementCategoryId = '';
    if (this.bankDraft?.direction !== 'income') return;
    if (type === 'transfer') {
      this.destinationAccountId = this.bankAccountId;
      this.selectedAccountId = '';
    } else if (previous === 'transfer') {
      this.selectedAccountId = this.bankAccountId;
      this.destinationAccountId = '';
    }
  }

  separateBankDrafts(draft: BankDraft): void {
    this.separatedTransfers.update((ids) => new Set([...ids, draft.id]));
  }

  get possibleBankDuplicate(): boolean {
    const draft = this.bankDraft;
    if (!draft) return false;
    const accountId =
      this.movementType === 'transfer' && draft.direction === 'income'
        ? this.destinationAccountId
        : this.selectedAccountId;
    const scannedDescription = normalizeSearch(draft.description ?? '');
    const direction = this.movementType === 'transfer' ? draft.direction : this.movementType;
    return this.transactions().some(
      (movement) =>
        movement.accountId === accountId &&
        movement.amount === this.movementAmount &&
        (movement.type === direction || movement.type === 'transfer_' + (direction === 'income' ? 'in' : 'out')) &&
        (!scannedDescription || normalizeSearch(movement.description) === scannedDescription) &&
        formatDate(movement.date, 'yyyy-MM-dd', 'en-US') === this.movementDate,
    );
  }

  async dismissBankDraft(): Promise<void> {
    if (!this.bankDraft || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.bankAlerts.dismiss(this.bankDraft.id);
      this.closeDialog();
    } catch {
      this.error.set('No se pudo quitar el aviso. Intenta de nuevo.');
    } finally {
      this.saving.set(false);
    }
  }

  async toggleFavorite(movement: Transaction): Promise<void> {
    if (this.favoriteIds().has(movement.id)) {
      await this.removeFavorite(movement.id);
      return;
    }
    this.error.set('');
    this.favoriteMovement = movement;
    this.favoriteName = movement.description || this.categoryNames().get(movement.categoryId ?? '') || '';
    this.dialog.set('favorite');
  }

  async saveFavorite(): Promise<void> {
    if (!this.favoriteMovement || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.favoriteService.add(this.favoriteMovement, this.favoriteName);
      this.closeDialog();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo guardar el favorito.');
    } finally {
      this.saving.set(false);
    }
  }

  applyFavorite(favorite: ExpenseFavorite): void {
    this.movementType = 'expense';
    this.selectedAccountId = favorite.accountId;
    this.destinationAccountId = '';
    this.movementDescription = favorite.description;
    this.movementCategoryId = this.categories().some(
      (category) => category.id === favorite.categoryId && !category.archived,
    )
      ? (favorite.categoryId ?? '')
      : '';
  }

  async removeFavorite(id: string): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.favoriteService.remove(id);
    } catch {
      this.error.set('No se pudo quitar el favorito.');
    } finally {
      this.saving.set(false);
    }
  }

  get budgetPreview(): { available: number; projected: number | null } | null {
    if (this.movementType !== 'expense' || !this.movementCategoryId) return null;
    const month =
      this.editing || this.receiptReview ? this.movementDate.slice(0, 7) : formatDate(new Date(), 'yyyy-MM', 'en-US');
    const budget = this.budgets().find((item) => item.month === month && item.categoryId === this.movementCategoryId);
    if (!budget) return null;

    let spent = 0;
    let replacedAmount = 0;
    for (const movement of this.transactions()) {
      if (
        movement.type !== 'expense' ||
        movement.categoryId !== budget.categoryId ||
        formatDate(movement.date, 'yyyy-MM', 'en-US') !== month
      )
        continue;
      spent += pesosToCents(movement.amount);
      if (movement.id === this.editing?.id) replacedAmount = movement.amount;
    }
    const availableCents = pesosToCents(budget.amount) - spent;
    const available = availableCents / 100;
    const amount = this.movementAmount ?? 0;
    const projected =
      isCopAmount(amount) && amount > 0
        ? (availableCents + pesosToCents(replacedAmount) - pesosToCents(amount)) / 100
        : null;
    return { available, projected };
  }

  private loadBudgetPreview(): void {
    this.budgets.set([]);
    void this.budgetService.getAll().then(
      (budgets) => this.budgets.set(budgets),
      () => this.budgets.set([]),
    );
  }

  setFilter(field: keyof typeof EMPTY_FILTERS, value: string): void {
    this.historyLimit.set(HISTORY_PAGE_SIZE);
    this.filters.update((filters) => ({ ...filters, [field]: value }));
  }

  clearFilters(): void {
    this.historyLimit.set(HISTORY_PAGE_SIZE);
    this.filters.set(EMPTY_FILTERS);
  }

  showMoreHistory(): void {
    this.historyLimit.update((limit) => limit + HISTORY_PAGE_SIZE);
  }

  editMovement(movement: Transaction, destinationId?: string): void {
    this.editing = movement;
    this.selectedAccountId = movement.accountId;
    this.destinationAccountId = destinationId ?? '';
    this.movementType = movement.type === 'income' || movement.type === 'expense' ? movement.type : 'transfer';
    this.movementAmount = movement.amount;
    this.movementDescription = movement.description;
    this.movementCategoryId = movement.categoryId ?? '';
    this.movementDate = formatDate(movement.date, 'yyyy-MM-dd', 'en-US');
    this.movementTime = movement.date.length > 10 ? formatDate(movement.date, 'HH:mm:ss', 'en-US') : '';
    this.error.set('');
    this.dialog.set('movement');
    this.loadBudgetPreview();
  }

  startMovement(type: 'expense' | 'income' = 'expense'): void {
    if (this.accounts().length) this.openNewMovement(type);
    else this.dialog.set('account');
  }

  openNewMovement(type: 'expense' | 'income' = 'expense'): void {
    this.cancelEdit();
    this.selectedAccountId ||= this.accounts()[0]?.id ?? '';
    this.movementType = type;
    this.destinationAccountId = '';
    this.dialog.set('movement');
    this.loadBudgetPreview();
  }

  closeDialog(): void {
    this.dialogClosing.set(true);
    this.dialog.set(null);
  }

  openFullForm(): void {
    void this.quickMovement.openFullForm().catch(() => {
      this.error.set('No se pudo abrir el formulario completo.');
    });
  }

  onDialogDismiss(): void {
    this.dialog.set(null);
    this.favoriteMovement = null;
    this.cancelEdit();
    if (this.accountToAdjust) this.openingBalance = null;
    this.accountToAdjust = null;
    this.dialogClosing.set(false);
    if (this.quickMovement.floating()) {
      const saved = this.pendingFeedback !== null;
      this.pendingFeedback = null;
      void this.quickMovement.finishWindow(saved).catch(() => this.openFullForm());
      return;
    }
    if (this.pendingFeedback) {
      this.feedback.show(this.pendingFeedback);
      this.pendingFeedback = null;
    }
  }

  ionViewWillEnter(): void {
    this.refreshCurrentMonth();
  }

  async ionViewDidEnter(): Promise<void> {
    const favoritesReady = this.favoriteService.load().catch(() => {});
    if (this.historyOnly || this.quickMovement.floating()) return;
    const bankAlertsReady = this.bankAlerts.refresh();
    try {
      const rules = await this.recurring.getAll();
      const today = formatDate(new Date(), 'yyyy-MM-dd', 'en-US');
      this.pendingRecurring.set(rules.filter((rule) => !rule.paused && rule.nextDate <= today).length);
    } catch {
      this.pendingRecurring.set(0);
    }
    await Promise.allSettled([favoritesReady, bankAlertsReady]);
    this.launchViewReady.set(true);
  }

  @HostListener('document:visibilitychange')
  refreshCurrentMonth(): void {
    this.currentMonth.set(localMonth(new Date()));
  }

  cancelEdit(): void {
    this.editing = null;
    this.movementDate = '';
    this.movementTime = '';
    this.sharedImageReview = false;
    this.receiptDestinationAccountId = '';
    this.receiptIncomingId = '';
    this.receiptReview = false;
    this.receiptHint = '';
    this.receiptOcrText = null;
    this.bankDraft = null;
    this.pairedBankDraft = null;
    this.bankAccountId = '';
    this.movementAmount = null;
    this.movementDescription = '';
    this.movementCategoryId = '';
    this.error.set('');
  }

  async removeMovement(movement: Transaction): Promise<void> {
    if (this.saving() || this.loading()) return;
    const subject = movement.transferId ? 'esta transferencia' : 'este movimiento';
    if (!window.confirm(`¿Eliminar ${subject}?`)) return;

    this.saving.set(true);
    this.error.set('');
    try {
      await this.finance.deleteMovement(movement.id);
      if (this.editing?.id === movement.id) this.cancelEdit();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo eliminar el movimiento.');
    } finally {
      this.saving.set(false);
    }
  }

  async ngOnInit(): Promise<void> {
    this.error.set('');

    try {
      await this.finance.load();

      this.selectedAccountId = this.accounts()[0]?.id ?? '';
    } catch (error) {
      console.error(error);
      this.error.set('No se pudieron cargar los datos.');
    }
  }

  getAccountBalance(account: Account): number {
    return this.finance.balanceFor(account.id);
  }

  getAccountName(accountId: string): string {
    return this.accounts().find((account) => account.id === accountId)?.name ?? 'Cuenta desconocida';
  }

  movementIcon(transaction: Transaction): string {
    if (transaction.type === 'transfer_in' || transaction.type === 'transfer_out') return swapHorizontalOutline;
    const category = normalizeSearch(this.categoryNames().get(transaction.categoryId ?? '') ?? '');
    if (/comida|aliment|restaurante/.test(category)) return fastFoodOutline;
    if (/transporte|gasolina|movilidad/.test(category)) return carOutline;
    if (/entretenimiento|ocio|suscrip/.test(category)) return gameControllerOutline;
    if (/hogar|vivienda|arriendo/.test(category)) return homeOutline;
    if (/salud|bienestar/.test(category)) return heartOutline;
    return transaction.type === 'income' ? arrowDownOutline : cartOutline;
  }

  formatMoney(value: number): string {
    return this.appearance.formatAmount(value);
  }

  async createAccount(): Promise<void> {
    if (this.saving() || this.loading()) return;

    this.saving.set(true);
    this.error.set('');

    try {
      if (this.accountToAdjust) {
        if (this.openingBalance === null) throw new Error('Ingresa el saldo que aparece en el banco.');
        await this.finance.adjustAccountBalance(this.accountToAdjust.id, this.openingBalance);
        this.closeDialog();
        return;
      }
      const account = await this.finance.addAccount(this.name, this.type, this.openingBalance ?? 0);

      if (!this.selectedAccountId) {
        this.selectedAccountId = account.id;
      }

      this.name = '';
      this.type = 'wallet';
      this.openingBalance = null;
      this.closeDialog();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo crear la cuenta.');
    } finally {
      this.saving.set(false);
    }
  }

  openBalanceAdjustment(account: Account): void {
    if (this.saving()) return;
    this.accountToAdjust = account;
    this.openingBalance = this.getAccountBalance(account);
    this.error.set('');
    this.dialog.set('account');
  }

  async createMovement(): Promise<void> {
    if (this.saving() || this.loading()) return;
    if (this.receiptReview && (!isCopAmount(this.movementAmount) || this.movementAmount <= 0)) {
      this.error.set('Ingresa un importe mayor a cero.');
      return;
    }
    if (this.receiptReview && !this.movementDate) {
      this.error.set('Selecciona la fecha del movimiento.');
      return;
    }
    if (
      this.possibleBankDuplicate &&
      !window.confirm('Hay un movimiento similar. ¿Guardar este como un movimiento distinto?')
    )
      return;

    const bankDraftId = this.bankDraft?.id;
    const receiptIncomingId = this.receiptIncomingId || undefined;
    if (receiptIncomingId && !this.receiptIncomingCandidates.some((draft) => draft.id === receiptIncomingId)) {
      this.error.set('El aviso vinculado ya no coincide. Revisa la selección antes de guardar.');
      return;
    }
    const pair = this.pairedBankDraft;
    const pairedTransfer =
      pair &&
      bankDraftId &&
      this.suggestedTransfers().get(bankDraftId)?.id === pair.id &&
      this.movementType === 'transfer' &&
      this.movementAmount === pair.amount &&
      !!this.selectedAccountId &&
      !!this.destinationAccountId &&
      this.selectedAccountId !== this.destinationAccountId;
    if (pair && this.movementType === 'transfer' && !pairedTransfer) {
      this.error.set(
        'Cambió la coincidencia o los datos de la transferencia. Cierra el aviso y revisa los movimientos por separado.',
      );
      return;
    }

    this.saving.set(true);
    this.error.set('');

    try {
      let date = this.movementDate || undefined;
      if (date && this.movementTime) date = new Date(date + 'T' + this.movementTime).toISOString();
      let movement: Transaction;
      if (this.editing) {
        const original = this.editing.date;
        const originalTime = original.length > 10 ? formatDate(original, 'HH:mm:ss', 'en-US') : '';
        const editedDate =
          this.movementDate === formatDate(original, 'yyyy-MM-dd', 'en-US') && this.movementTime === originalTime
            ? original
            : (date ?? original);
        movement = await this.finance.updateMovement(this.editing.id, {
          accountId: this.selectedAccountId,
          destinationId: this.destinationAccountId,
          amount: this.movementAmount ?? 0,
          description: this.movementDescription,
          categoryId: this.movementCategoryId || null,
          date: editedDate,
        });
      } else if (this.movementType === 'transfer') {
        movement = await this.finance.addTransfer(
          this.selectedAccountId,
          this.destinationAccountId,
          this.movementAmount ?? 0,
          this.movementDescription,
          date,
          pairedTransfer ? pair.id : bankDraftId,
          pairedTransfer ? bankDraftId : receiptIncomingId,
        );
      } else {
        movement = await this.finance.addMovement(
          this.selectedAccountId,
          this.movementType,
          this.movementAmount ?? 0,
          this.movementDescription,
          this.movementCategoryId || null,
          date,
          bankDraftId,
        );
      }

      const title =
        this.movementType === 'transfer'
          ? `${this.getAccountName(this.selectedAccountId)} → ${this.getAccountName(this.destinationAccountId)}`
          : movement.description || (movement.type === 'expense' ? 'Gasto guardado' : 'Ingreso guardado');
      this.pendingFeedback = { id: movement.id, title, amount: movement.amount };
      const ids = [bankDraftId, pairedTransfer ? pair.id : receiptIncomingId].filter((id): id is string => !!id);
      if (ids.length) {
        const results = await Promise.allSettled(ids.map((id) => this.bankAlerts.dismiss(id)));
        if (results.some((result) => result.status === 'rejected')) {
          this.bankAlerts.error.set('Se guardó el movimiento. No se pudo quitar el aviso.');
        }
      }
      this.closeDialog();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo guardar el movimiento.');
    } finally {
      this.saving.set(false);
    }
  }
}
