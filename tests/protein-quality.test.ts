import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  proteinQuality,
  referencePatterns,
  parseHubEvidence,
  essentialGroups,
} from '../packages/shared/src/protein-quality.ts';
const groups = Object.fromEntries(essentialGroups.map((k) => [k, 100])) as Record<string, number>;
test('scores use protein-weighted mixtures, truncate PDCAAS only, and never average DIAAS scores', () => {
  const r = proteinQuality(
    [
      {
        proteinG: 10,
        aaMgPerG: groups,
        fecalFraction: 0.8,
        ilealMgPerG: Object.fromEntries(essentialGroups.map((k) => [k, 80])),
      },
      { proteinG: 30, aaMgPerG: groups, fecalFraction: 1, ilealMgPerG: groups },
    ],
    referencePatterns.preschool1991,
    referencePatterns.over3_2013,
  );
  assert.equal(r.pdcaas?.score, 100);
  assert.ok(r.diaas!.score > 100);
  assert.equal(r.fecalCoverage, 1);
  assert.equal(r.ilealCoverage, 1);
});
test('missing evidence blocks only the affected metric', () => {
  const r = proteinQuality(
    [
      { proteinG: 10, aaMgPerG: groups, fecalFraction: 0.8 },
      { proteinG: 10, aaMgPerG: groups },
    ],
    referencePatterns.preschool1991,
    referencePatterns.over3_2013,
  );
  assert.ok(r.aas);
  assert.equal(r.pdcaas, null);
  assert.equal(r.diaas, null);
  assert.equal(r.fecalCoverage, 0.5);
});
test('Hub parser accepts true fecal measures only, matches exact NI_ID and preserves missing amino acids', () => {
  const a =
    'NI_ID,fdcId,food identifier,food description,Protein,histidine,isoleucine,leucine,lysine,methionine+cysteine,phenylalanine+tyrosine,threonine,tryptophan,valine,Food Composition Ref\nPRO_1,123,x,Food,10,0.2,0.3,0.5,0.4,0.3,0.5,0.4,,0.5,Composition source';
  const c =
    'NI_ID,Food group,Food,Correction Factor  (%),Correction Factor SD,Species,Sample Location,Protein Form,Calculation,Model,Protein (g),n,Analysis method(s),Data Collection Source,Original Data Source(s),Notes,Diet\nPRO_1,,Food,80,,rat,fecal,crude protein,true digestibility,in vivo,,,,Source,Study,,\nPRO_2,,Food,90,,rat,fecal,crude protein,apparent digestibility,in vivo,,,,Source,Study,,';
  const rows = parseHubEvidence(a, c);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].fecalFraction, 0.8);
  assert.equal(rows[0].aaMgPerG.tryptophan, undefined);
  assert.equal(rows[0].fdcId, '123');
});

import { bundledEvidence } from '../packages/shared/src/protein-evidence.ts';
import { validateEvidence } from '../packages/shared/src/protein-quality.ts';
test('bundled Hub evidence retains provenance and valid complete profiles', () => {
  assert.equal(bundledEvidence.length, 251);
  assert.equal(new Set(bundledEvidence.map((x) => x.fdcId).filter(Boolean)).size, 76);
  for (const e of bundledEvidence) {
    validateEvidence(e);
    assert.equal(Object.keys(e.aaMgPerG).length, 9);
    assert.ok(e.measurementIds[0].startsWith('PRO_'));
    assert.ok(e.source && e.compositionSource);
  }
});

import { literatureEvidence } from '../packages/shared/src/protein-literature.ts';
test('literature mean references reproduce published rounded child scores; hemp lacks tryptophan', () => {
  assert.equal(literatureEvidence.length, 17);
  for (const e of literatureEvidence) validateEvidence(e);
  const rice = literatureEvidence[1];
  const r = proteinQuality(
    [{ proteinG: 10, aaMgPerG: rice.aaMgPerG, ilealMgPerG: rice.ilealMgPerG }],
    referencePatterns.preschool1991,
    referencePatterns.child2013,
  );
  assert.equal(Math.round(r.diaas!.score), 47);
  assert.equal(r.aas, null);
  assert.equal(r.pdcaas, null);
  const hemp = literatureEvidence[3];
  assert.equal(proteinQuality([{ proteinG: 10, aaMgPerG: {}, ilealMgPerG: hemp.ilealMgPerG }]).diaas, null);
});

import { ilealEvidence } from '../packages/shared/src/protein-ileal.ts';
test('perfis ileais adicionais preservam medidas e lacunas sem fabricar DIAAS', () => {
  assert.equal(ilealEvidence.length, 311);
  for (const e of ilealEvidence) {
    validateEvidence(e);
    assert.ok(Object.keys(e.ilealMgPerG!).length >= 3);
    assert.equal(e.ilealMgPerG?.methionine_cysteine, undefined);
    assert.equal(e.ilealMgPerG?.phenylalanine_tyrosine, undefined);
    assert.equal(
      proteinQuality([{ proteinG: 10, aaMgPerG: e.aaMgPerG, ilealMgPerG: e.ilealMgPerG }]).diaas,
      null,
    );
  }
});
