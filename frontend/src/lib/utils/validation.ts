import { m } from '$lib/i18n';

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

// ===== VALIDACIÓN DE CAMPAÑAS =====
export function validateCampaignName(name: string): ValidationResult {
  if (!name || !name.trim()) {
    return { valid: false, error: m.dashboard.nameEmpty };
  }
  
  const trimmed = name.trim();
  
  if (trimmed.length < 3) {
    return { valid: false, error: m.dashboard.nameShort };
  }
  
  if (trimmed.length > 100) {
    return { valid: false, error: m.dashboard.nameLong };
  }
  
  if (/[<>{}[\]\\]/.test(trimmed)) {
    return { valid: false, error: m.dashboard.nameCharacters };
  }
  
  return { valid: true };
}

// ===== VALIDACIÓN DE PERSONAJES =====
export function validateCharacterName(name: string): ValidationResult {
  if (!name || !name.trim()) {
    return { valid: false, error: m.characters.validation.nameEmpty };
  }
  
  const trimmed = name.trim();
  
  if (trimmed.length < 2) {
    return { valid: false, error: m.characters.validation.nameShort };
  }
  
  if (trimmed.length > 50) {
    return { valid: false, error: m.characters.validation.nameLong };
  }
  
  return { valid: true };
}

export function validateCharacterClass(className: string): ValidationResult {
  if (!className || !className.trim()) {
    return { valid: false, error: m.characters.validation.classEmpty };
  }
  
  const trimmed = className.trim();
  
  if (trimmed.length < 2) {
    return { valid: false, error: m.characters.validation.classShort };
  }
  
  if (trimmed.length > 50) {
    return { valid: false, error: m.characters.validation.classLong };
  }
  
  return { valid: true };
}

export function validateLevel(level: number): ValidationResult {
  if (level < 1) {
    return { valid: false, error: m.characters.validation.levelMin };
  }
  
  if (level > 20) {
    return { valid: false, error: m.characters.validation.levelMax };
  }
  
  return { valid: true };
}

export function validateHP(hp: number, max?: number): ValidationResult {
  if (hp < 0) {
    return { valid: false, error: m.characters.validation.hpNegative };
  }
  
  if (hp > 999) {
    return { valid: false, error: m.characters.validation.hpLarge };
  }
  
  if (max !== undefined && hp > max) {
    return { valid: false, error: m.characters.validation.hpOverMax };
  }
  
  return { valid: true };
}

export function validateArmorClass(ac: number): ValidationResult {
  if (ac < 1) {
    return { valid: false, error: m.characters.validation.armorMin };
  }
  
  if (ac > 30) {
    return { valid: false, error: m.characters.validation.armorMax };
  }
  
  return { valid: true };
}

export function validateInitiative(initiative: number): ValidationResult {
  if (initiative < -100) {
    return { valid: false, error: m.characters.validation.initiativeMin };
  }
  
  if (initiative > 100) {
    return { valid: false, error: m.characters.validation.initiativeMax };
  }
  
  return { valid: true };
}

// ===== VALIDACIÓN DE ENCUENTROS =====
export function validateEncounterName(name: string): ValidationResult {
  if (!name || !name.trim()) {
    return { valid: false, error: m.combat.errors.nameEmpty };
  }
  
  const trimmed = name.trim();
  
  if (trimmed.length < 3) {
    return { valid: false, error: m.combat.errors.nameShort };
  }
  
  if (trimmed.length > 100) {
    return { valid: false, error: m.combat.errors.nameLong };
  }
  
  return { valid: true };
}

// ===== VALIDACIÓN DE NOTAS =====
export function validateNoteTitle(title: string): ValidationResult {
  if (!title || !title.trim()) {
    return { valid: false, error: m.notes.titleEmpty };
  }
  
  const trimmed = title.trim();
  
  if (trimmed.length > 200) {
    return { valid: false, error: m.notes.titleLong };
  }
  
  return { valid: true };
}

export function validateNoteContent(content: string): ValidationResult {
  if (content.length > 10000) {
    return { valid: false, error: m.notes.contentLong };
  }
  
  return { valid: true };
}

export function validateNoteTags(tags: string[]): ValidationResult {
  if (tags.length > 10) {
    return { valid: false, error: m.notes.tooManyTags };
  }
  
  for (const tag of tags) {
    if (tag.length > 30) {
      return { valid: false, error: m.notes.tagLong };
    }
  }
  
  return { valid: true };
}
export interface ValidationResult {
  valid: boolean;
  error?: string;
}

// ===== VALIDACIÓN DE ITEMS =====

export function validateItemName(name: string): ValidationResult {
  if (!name || !name.trim()) {
    return { valid: false, error: m.inventory.validation.nameEmpty };
  }
  
  const trimmed = name.trim();
  
  if (trimmed.length < 1) {
    return { valid: false, error: m.inventory.validation.nameShort };
  }
  
  if (trimmed.length > 100) {
    return { valid: false, error: m.inventory.validation.nameLong };
  }
  
  // ✅ NUEVO: Validar caracteres especiales peligrosos
  if (/[<>{}[\]\\]/.test(trimmed)) {
    return { valid: false, error: m.inventory.validation.nameCharacters };
  }
  
  return { valid: true };
}

export function validateItemQuantity(quantity: number): ValidationResult {
  if (quantity < 0) {
    return { valid: false, error: m.inventory.validation.quantityNegative };
  }
  
  if (quantity > 999) {
    return { valid: false, error: m.inventory.validation.quantityMax };
  }
  
  if (!Number.isInteger(quantity)) {
    return { valid: false, error: m.inventory.validation.quantityWhole };
  }
  
  return { valid: true };
}

export function validateItemValue(value: number): ValidationResult {
  if (value < 0) {
    return { valid: false, error: m.inventory.validation.valueNegative };
  }
  
  // Los mismos topes que las reglas de Firestore.
  if (value > 999999) {
    return { valid: false, error: m.inventory.validation.valueMax };
  }
  
  // ✅ NUEVO: Advertencia para valores muy altos (no error, solo warning)
  if (value > 500000) {
    return { 
      valid: true, 
      error: m.inventory.validation.valueHigh 
    };
  }
  
  return { valid: true };
}

export function validateItemDescription(description: string): ValidationResult {
  if (description.length > 1000) {
    return { valid: false, error: m.inventory.validation.descriptionLong };
  }
  
  return { valid: true };
}

// ===== VALIDACIÓN DE CURRENCY =====

export function validateCurrency(currency: number): ValidationResult {
  if (currency < 0) {
    return { valid: false, error: m.inventory.validation.coinNegative };
  }
  
  if (!Number.isInteger(currency)) {
    return { valid: false, error: m.inventory.validation.coinWhole };
  }
  
  // ✅ CORREGIDO: Límite más realista
  if (currency > 999999999) {
    return { valid: false, error: m.inventory.validation.coinMax };
  }
  
  // ✅ NUEVO: Advertencia para cantidades muy altas
  if (currency > 100000) {
    return { 
      valid: true, 
      error: m.inventory.validation.coinHigh 
    };
  }
  
  return { valid: true };
}

// ===== HELPER GENERAL =====

export function validateAll(...validations: ValidationResult[]): ValidationResult {
  for (const validation of validations) {
    if (!validation.valid) {
      return validation;
    }
  }
  
  return { valid: true };
}

// ===== VALIDACIÓN COMPLETA DE ITEM =====

export interface CreateItemData {
  name: string;
  type: string;
  description?: string;
  quantity: number;
  value: number;
}

export function validateCompleteItem(data: CreateItemData): ValidationResult {
  const nameValidation = validateItemName(data.name);
  if (!nameValidation.valid) return nameValidation;
  
  const quantityValidation = validateItemQuantity(data.quantity);
  if (!quantityValidation.valid) return quantityValidation;
  
  const valueValidation = validateItemValue(data.value);
  if (!valueValidation.valid) return valueValidation;
  
  if (data.description) {
    const descValidation = validateItemDescription(data.description);
    if (!descValidation.valid) return descValidation;
  }
  
  return { valid: true };
}

// ✅ NUEVO: Convertir monedas a GP
export function convertToGold(currency: { copper: number; silver: number; gold: number; platinum: number }): number {
  return (
    currency.copper * 0.01 +
    currency.silver * 0.1 +
    currency.gold +
    currency.platinum * 10
  );
}

// ✅ NUEVO: Convertir GP a monedas óptimas
export function optimizeCurrency(goldAmount: number): { copper: number; silver: number; gold: number; platinum: number } {
  let remaining = Math.round(goldAmount * 100); // Convertir a copper
  
  const platinum = Math.floor(remaining / 1000);
  remaining -= platinum * 1000;
  
  const gold = Math.floor(remaining / 100);
  remaining -= gold * 100;
  
  const silver = Math.floor(remaining / 10);
  remaining -= silver * 10;
  
  return {
    platinum,
    gold,
    silver,
    copper: remaining
  };
}