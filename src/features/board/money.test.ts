import { describe, expect, it } from 'vitest';
import { formatMoney, parseAmount } from './money';

describe('parseAmount', () => {
  it('читает обычные суммы', () => {
    expect(parseAmount('50000')).toBe(50000);
    expect(parseAmount('50 000 ₽')).toBe(50000);
    expect(parseAmount('50\u00a0000 руб')).toBe(50000);
  });
  it('читает точку как разделитель тысяч', () => {
    expect(parseAmount('50.000')).toBe(50000);
  });
  it('читает «к», «тыс» и «млн»', () => {
    expect(parseAmount('50к')).toBe(50000);
    expect(parseAmount('45 тыс')).toBe(45000);
    expect(parseAmount('1,5 млн')).toBe(1500000);
    expect(parseAmount('2.5м')).toBe(2500000);
  });
  it('без числа даёт 0', () => {
    expect(parseAmount('')).toBe(0);
    expect(parseAmount('договоримся')).toBe(0);
  });
});

describe('formatMoney', () => {
  it('ноль и минус дают пустую строку', () => {
    expect(formatMoney(0)).toBe('');
    expect(formatMoney(-5)).toBe('');
  });
  it('форматирует рубли, тысячи и миллионы', () => {
    expect(formatMoney(900)).toBe('900 ₽');
    expect(formatMoney(450000)).toBe('450 тыс ₽');
    expect(formatMoney(1250000)).toBe('1,3 млн ₽');
    expect(formatMoney(2000000)).toBe('2 млн ₽');
  });
});
