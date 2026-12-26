// ============================================================
// Dead Block / Anchor Force Calculator — Pure TypeScript
// ============================================================

import type { DeadBlockResult, DeadBlockDefinition, CalculationStep } from '../../models/types';

export interface DeadBlockInput {
  cableTension: number;    // kN
  cableAngle: number;      // degrees from horizontal
  block: DeadBlockDefinition;
}

export function calculateDeadBlockForces(input: DeadBlockInput): {
  result: DeadBlockResult;
  steps: CalculationStep[];
} {
  const { cableTension, cableAngle, block } = input;
  const steps: CalculationStep[] = [];
  const angleRad = (cableAngle * Math.PI) / 180;

  // Horizontal and vertical components
  const Hd = cableTension * Math.cos(angleRad);
  const Vd = cableTension * Math.sin(angleRad);
  const Rd = Math.sqrt(Hd * Hd + Vd * Vd);

  steps.push({
    title: 'Dead Block Horizontal Force',
    equation: 'H_D = T \\cos\\theta',
    variables: [
      { name: 'Cable Tension', symbol: 'T', value: cableTension, unit: 'kN' },
      { name: 'Cable Angle', symbol: '\\theta', value: cableAngle, unit: '°' },
    ],
    result: { name: 'H_D', value: Hd, unit: 'kN' },
  });

  steps.push({
    title: 'Dead Block Vertical Force',
    equation: 'V_D = T \\sin\\theta',
    variables: [
      { name: 'Cable Tension', symbol: 'T', value: cableTension, unit: 'kN' },
      { name: 'Cable Angle', symbol: '\\theta', value: cableAngle, unit: '°' },
    ],
    result: { name: 'V_D', value: Vd, unit: 'kN' },
  });

  // Block weight
  const blockWeight = block.width * block.height * block.depth * block.concreteDensity;

  // Sliding check
  const slidingResistance = (blockWeight - Vd) * block.frictionCoeff;
  const slidingFS = Hd > 0 ? slidingResistance / Hd : null;

  // Overturning check (moments about the toe — the bottom edge on the
  // pylon side). The cable/backstay attaches at the top-centre of the
  // block, so:
  //   resisting moment   M_R = W × (B/2)
  //   overturning moment M_O = H_D × h + V_D × (B/2)
  // where B = block width and h = block height.
  const netVerticalForce = blockWeight - Vd;
  const resistingMoment = blockWeight * (block.width / 2);
  const overturningMomentHorizontal = Hd * block.height;
  const overturningMomentVertical = Vd * (block.width / 2);
  const overturningMoment = overturningMomentHorizontal + overturningMomentVertical;
  const overturningFS = overturningMoment > 0 ? resistingMoment / overturningMoment : null;

  // Location of the ground resultant measured from the toe into the base.
  // Positive = resultant still acts within the base; negative = the
  // resultant falls outside the base (overturning / uplift).
  const resultantDistanceFromToe = netVerticalForce !== 0
    ? (resistingMoment - overturningMoment) / netVerticalForce
    : 0;
  // Eccentricity of the resultant from the base centre, positive toward toe.
  const eccentricity = block.width / 2 - resultantDistanceFromToe;

  // Bearing pressure (linear distribution under the base)
  const baseArea = block.width * block.depth;
  const bearingMax = baseArea > 0 && block.width > 0 && netVerticalForce > 0
    ? (netVerticalForce / baseArea) * (1 + (6 * Math.abs(eccentricity)) / block.width)
    : null;
  const bearingMin = baseArea > 0 && block.width > 0 && netVerticalForce > 0
    ? (netVerticalForce / baseArea) * (1 - (6 * Math.abs(eccentricity)) / block.width)
    : null;

  if (slidingFS !== null) {
    steps.push({
      title: 'Sliding Factor of Safety',
      equation: 'FS_{sliding} = \\frac{(W - V_D) \\mu}{H_D}',
      variables: [
        { name: 'Block Weight', symbol: 'W', value: blockWeight, unit: 'kN' },
        { name: 'Vertical Force', symbol: 'V_D', value: Vd, unit: 'kN' },
        { name: 'Friction', symbol: '\\mu', value: block.frictionCoeff, unit: '' },
        { name: 'Horizontal Force', symbol: 'H_D', value: Hd, unit: 'kN' },
      ],
      result: { name: 'FS_{sliding}', value: slidingFS, unit: '' },
    });
  }

  // Overturning calculation — moments about the toe (bottom edge on the
  // pylon side). The backstay attaches at the top-centre of the block.
  steps.push({
    title: 'Dead Block Resisting Moment',
    equation: 'M_R = W \\frac{B}{2}',
    variables: [
      { name: 'Block Weight', symbol: 'W', value: blockWeight, unit: 'kN' },
      { name: 'Block Width', symbol: 'B', value: block.width, unit: 'm' },
    ],
    result: { name: 'M_R', value: resistingMoment, unit: 'kNm' },
  });

  steps.push({
    title: 'Dead Block Overturning Moment',
    equation: 'M_O = H_D h + V_D \\frac{B}{2}',
    variables: [
      { name: 'Horizontal Force', symbol: 'H_D', value: Hd, unit: 'kN' },
      { name: 'Block Height', symbol: 'h', value: block.height, unit: 'm' },
      { name: 'Vertical Force', symbol: 'V_D', value: Vd, unit: 'kN' },
      { name: 'Block Width', symbol: 'B', value: block.width, unit: 'm' },
    ],
    result: { name: 'M_O', value: overturningMoment, unit: 'kNm' },
    explanation: `H_D x h = ${overturningMomentHorizontal.toFixed(2)} kNm; V_D x B/2 = ${overturningMomentVertical.toFixed(2)} kNm.`,
  });

  if (overturningFS !== null) {
    steps.push({
      title: 'Dead Block Overturning Factor of Safety',
      equation: 'FS_{OT} = \\frac{M_R}{M_O}',
      variables: [
        { name: 'Resisting Moment', symbol: 'M_R', value: resistingMoment, unit: 'kNm' },
        { name: 'Overturning Moment', symbol: 'M_O', value: overturningMoment, unit: 'kNm' },
      ],
      result: { name: 'FS_{OT}', value: overturningFS, unit: '' },
    });
  }

  steps.push({
    title: 'Dead Block Resultant Location',
    equation: 'x_{toe} = \\frac{M_R - M_O}{W - V_D}',
    variables: [
      { name: 'Resisting Moment', symbol: 'M_R', value: resistingMoment, unit: 'kNm' },
      { name: 'Overturning Moment', symbol: 'M_O', value: overturningMoment, unit: 'kNm' },
      { name: 'Net Vertical Force', symbol: 'W - V_D', value: netVerticalForce, unit: 'kN' },
    ],
    result: { name: 'x_{toe}', value: resultantDistanceFromToe, unit: 'm' },
    explanation: 'Measured from the toe into the base; negative means the resultant falls outside the base.',
  });

  return {
    result: {
      Hd,
      Vd,
      Rd,
      cableTension,
      cableAngle,
      blockWeight,
      slidingFS,
      overturningFS,
      resistingMoment,
      overturningMoment,
      overturningMomentHorizontal,
      overturningMomentVertical,
      netVerticalForce,
      resultantDistanceFromToe,
      eccentricity,
      bearingPressureMax: bearingMax,
      bearingPressureMin: bearingMin,
    },
    steps,
  };
}
