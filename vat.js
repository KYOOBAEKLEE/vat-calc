// 부가세 계산 모듈 — 기준: 부가가치세법(2026-01-02 시행) 30·46·61·63·69조, 시행령(2026-04-01 시행) 88·109·111조
// 확인일 2026-12-06. 카드 우대(1.3%·연 1천만)는 2026-12-02 국회 본회의에서 2027-12-31까지 연장 의결(공포 확인 전).
var VAT = {
  CARD_RATE: 13, CARD_LIMIT: 10000000,          // 1.3%(천분율), 연 한도
  SIMPLE_LIMIT: 104000000, EXEMPT: 48000000,    // 간이 기준(시행령 109조), 납부면제(법 69조)
  // 시행령 111조② 업종별 부가가치율(%)
  RATES: [
    ['소매업·음식점업·재생용 재료수집 및 판매업', 15],
    ['제조업·농업·임업·어업·소화물 전문 운송업', 20],
    ['숙박업', 25],
    ['건설업·운수 및 창고업·정보통신업', 30],
    ['금융·보험 관련, 전문·과학·기술서비스, 사업시설관리·사업지원·임대서비스, 부동산 관련 서비스, 부동산임대업', 40],
    ['그 밖의 서비스업', 30]
  ]
};

// 공급가액 → 세액·합계. 세액 원 미만 버림(가정: 세금계산서 실무 관행)
function vatFromSupply(supply) {
  var tax = Math.floor(supply / 10);
  return { supply: supply, tax: tax, total: supply + tax };
}

// 합계(부가세 포함) → 공급가액·세액. 공급가액 = 합계×10/11 반올림, 세액 = 합계 − 공급가액(가정: 흔한 역산 방식)
function vatFromTotal(total) {
  var supply = Math.round(total * 10 / 11);
  return { supply: supply, tax: total - supply, total: total };
}

// 카드 매출세액공제(법 46조): 개인사업자·직전연도 공급가액 10억 이하. 공제 전 납부세액을 넘지 못함
function cardCredit(cardAmount, payable, usedThisYear) {
  if (payable <= 0) return 0;
  var c = Math.floor(cardAmount * VAT.CARD_RATE / 1000);
  c = Math.min(c, Math.max(0, VAT.CARD_LIMIT - (usedThisYear || 0)));
  return Math.min(c, payable);
}

// 일반과세자: 매출세액 − 매입세액 − 카드공제. 음수면 환급
function generalVat(salesSupply, buySupply, cardAmount, eligible) {
  var out = Math.floor(salesSupply / 10), inp = Math.floor(buySupply / 10), base = out - inp;
  var credit = eligible ? cardCredit(cardAmount, base) : 0;
  return { out: out, inp: inp, base: base, credit: credit, pay: base - credit };
}

// 간이과세자(법 63조): 공급대가×부가가치율×10% − 매입 공급대가×0.5% − 카드공제, 공제 합계는 납부세액 한도(63조⑥)
function simpleVat(salesTotal, ratePct, buyTotal, cardAmount) {
  var base = Math.floor(salesTotal * ratePct / 1000);
  var buyCredit = Math.floor(buyTotal * 5 / 1000);
  var card = Math.min(Math.floor(cardAmount * VAT.CARD_RATE / 1000), VAT.CARD_LIMIT);
  var credit = Math.min(base, buyCredit + card);
  return { base: base, buyCredit: buyCredit, card: card, credit: credit, pay: base - credit,
           exempt: salesTotal < VAT.EXEMPT, overLimit: salesTotal >= VAT.SIMPLE_LIMIT };
}

// 자체검사(조문 계산식 손계산 값)
(function () {
  var eq = function (a, b, m) { if (a !== b) throw new Error('vat assert: ' + m + ' ' + a + ' != ' + b); };
  eq(vatFromSupply(10000).total, 11000, '1만 공급');
  eq(vatFromSupply(12345).tax, 1234, '버림');
  eq(vatFromTotal(11000).supply, 10000, '11000 역산');
  eq(vatFromTotal(10000).supply, 9091, '1만 역산 공급');
  eq(vatFromTotal(10000).tax, 909, '1만 역산 세액');
  eq(vatFromTotal(100000).tax, 9091, '10만 역산');
  eq(vatFromTotal(1100000).supply, 1000000, '110만 역산');
  eq(generalVat(50000000, 30000000, 0, true).pay, 2000000, '일반 기본');
  eq(generalVat(50000000, 30000000, 22000000, true).pay, 1714000, '일반 카드 286,000');
  eq(generalVat(50000000, 30000000, 22000000, false).pay, 2000000, '법인 카드공제 없음');
  eq(generalVat(10000000, 9000000, 100000000, true).pay, 0, '카드공제는 납부세액 한도');
  eq(generalVat(10000000, 20000000, 50000000, true).pay, -1000000, '환급엔 카드공제 없음');
  eq(generalVat(2000000000, 0, 1000000000, true).credit, 10000000, '연 한도 1천만');
  eq(cardCredit(1000000000, 99999999, 7000000), 3000000, '남은 한도');
  var s = simpleVat(80000000, 15, 33000000, 60000000);
  eq(s.base, 1200000, '간이 음식점 8천만×15%×10%'); eq(s.buyCredit, 165000, '매입 0.5%'); eq(s.card, 780000, '카드 1.3%'); eq(s.pay, 255000, '간이 납부');
  eq(simpleVat(50000000, 15, 200000000, 50000000).pay, 0, '간이 공제 초과분 없음');
  eq(simpleVat(47999999, 30, 0, 0).exempt, true, '4,800만 미만 면제');
  eq(simpleVat(48000000, 30, 0, 0).exempt, false, '4,800만은 면제 아님');
  eq(simpleVat(104000000, 30, 0, 0).overLimit, true, '1억400만 이상 일반 전환');
  eq(VAT.RATES.length, 6, '업종 6구분');
})();

if (typeof module !== 'undefined') module.exports = { VAT: VAT, vatFromSupply: vatFromSupply, vatFromTotal: vatFromTotal, cardCredit: cardCredit, generalVat: generalVat, simpleVat: simpleVat };
