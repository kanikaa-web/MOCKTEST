/* Hand-crafted braided delta aqueduct topologies for all 4 levels (1280×720 virtual space) */
(function () {
  window.HYDRA_LEVELS = [
    /* ──────────────────────────────────────────────────────────
       LEVEL 1 — UPPER WEIR
       2 Ember Sources · 2 Switches · 1 Crossing · 1 Floodgate · 2 Piles · 1 Door
       ────────────────────────────────────────────────────────── */
    {
      id: 1,
      name: 'UPPER WEIR',
      parTime: 48,
      empInterval: 24.0,
      empLockDuration: 2.5,
      empPylon: { x: 640, y: 86 },
      coolingFactor: 0.5,
      dredgeCooldown: 1.0,
      chargeRate: 6.8,
      decayRate: 1.2,
      coolantTempC: 18,
      nodes: [
        { id: 'src1', type: 'source', x: 112, y: 292, flow: 1.0, temp: 1.0, label: 'NORTH EMBER' },
        { id: 'src2', type: 'source', x: 112, y: 500, flow: 1.0, temp: 1.0, label: 'SOUTH EMBER' },

        { id: 'sw1', type: 'switch', x: 292, y: 292, activeOut: 0 },
        { id: 'sw2', type: 'switch', x: 292, y: 500, activeOut: 0 },

        { id: 'cx1', type: 'crossing', x: 642, y: 500 },
        { id: 'mg1', type: 'merge', x: 832, y: 270 },
        { id: 'mg2', type: 'merge', x: 832, y: 510 },

        { id: 'p1', type: 'pile', x: 966, y: 270, doorId: 'd1', capacity: 100, label: 'N-1' },
        { id: 'p2', type: 'pile', x: 966, y: 510, doorId: 'd1', capacity: 100, label: 'S-1' }
      ],
      edges: [
        { from: 'src1', to: 'sw1', curve: 0 },
        { from: 'src2', to: 'sw2', curve: 0 },
        { from: 'sw1', to: 'mg1', outIndex: 0, curve: -12 },
        { from: 'sw1', to: 'mg2', outIndex: 1, curve: 26 },
        { from: 'sw2', to: 'mg1', outIndex: 0, curve: -48 },
        { from: 'sw2', to: 'cx1', outIndex: 1, curve: 0 },
        { from: 'cx1', to: 'mg2', curve: -10 },

        { from: 'mg1', to: 'p1', curve: 0 },
        { from: 'mg2', to: 'p2', curve: 0 }
      ],
      doors: [
        { id: 'd1', label: 'A1', y: 390, piles: ['p1', 'p2'] }
      ],
      floodgates: [
        {
          id: 'fg1',
          crossingId: 'cx1',
          gx: 640,
          gy: 420,
          exitX: 640,
          exitY: 578,
          interval: 26,
          offset: 14,
          warningDuration: 5,
          throttleRadius: 350,
          throttleDuration: 2.2,
          throttleFactor: 0.76,
          siltDuration: 6.5,
          integrityDamage: 3
        }
      ],
      gantry: { x: 240, y: 690, width: 780 }
    },

    /* ──────────────────────────────────────────────────────────
       LEVEL 2 — BRAIDED BASIN
       3 Ember Sources · 4 Cross-Linked Switches · 3 Crossings · 3 Staggered Floodgates
       3 Thermopiles (central T2 hub) · 2 Doors
       ────────────────────────────────────────────────────────── */
    {
      id: 2,
      name: 'BRAIDED BASIN',
      parTime: 68,
      empInterval: 9.5,
      empLockDuration: 5.0,
      empPylon: { x: 640, y: 86 },
      coolingFactor: 0.4,
      dredgeCooldown: 1.05,
      chargeRate: 14,
      decayRate: 3.6,
      coolantTempC: 14,
      nodes: [
        { id: 'src1', type: 'source', x: 110, y: 204, flow: 1.0, temp: 1.0, label: 'NORTH EMBER' },
        { id: 'src2', type: 'source', x: 110, y: 390, flow: 1.0, temp: 1.0, label: 'CENTER EMBER' },
        { id: 'src3', type: 'source', x: 110, y: 576, flow: 1.0, temp: 1.0, label: 'SOUTH EMBER' },

        { id: 'sw1', type: 'switch', x: 266, y: 204, activeOut: 0 },
        { id: 'sw2', type: 'switch', x: 266, y: 390, activeOut: 0 },
        { id: 'sw3', type: 'switch', x: 266, y: 576, activeOut: 0 },

        { id: 'cx1', type: 'crossing', x: 462, y: 286 },
        { id: 'cx2', type: 'crossing', x: 462, y: 494 },
        { id: 'sw4', type: 'switch', x: 646, y: 390, activeOut: 1 },
        { id: 'cx3', type: 'crossing', x: 780, y: 390 },

        { id: 'mg1', type: 'merge', x: 856, y: 204 },
        { id: 'mg2', type: 'merge', x: 856, y: 390 },
        { id: 'mg3', type: 'merge', x: 856, y: 576 },

        { id: 'p1', type: 'pile', x: 984, y: 204, doorId: 'd1', capacity: 100, label: 'T1' },
        { id: 'p2', type: 'pile', x: 984, y: 390, doorId: 'd2', capacity: 100, label: 'T2' },
        { id: 'p3', type: 'pile', x: 984, y: 576, doorId: 'd2', capacity: 100, label: 'T3' }
      ],
      edges: [
        { from: 'src1', to: 'sw1', curve: 0 },
        { from: 'src2', to: 'sw2', curve: 0 },
        { from: 'src3', to: 'sw3', curve: 0 },

        { from: 'sw1', to: 'mg1', outIndex: 0, curve: -8 },
        { from: 'sw1', to: 'cx1', outIndex: 1, curve: 16 },
        { from: 'sw2', to: 'cx1', outIndex: 0, curve: -18 },
        { from: 'sw2', to: 'cx2', outIndex: 1, curve: 18 },
        { from: 'sw3', to: 'cx2', outIndex: 0, curve: -16 },
        { from: 'sw3', to: 'mg3', outIndex: 1, curve: 8 },

        { from: 'cx1', to: 'mg1', curve: -18 },
        { from: 'cx1', to: 'sw4', curve: 18 },
        { from: 'cx2', to: 'sw4', curve: -18 },
        { from: 'cx2', to: 'mg3', curve: 18 },

        { from: 'sw4', to: 'cx3', outIndex: 0, curve: -12 },
        { from: 'sw4', to: 'mg3', outIndex: 1, curve: 18 },
        { from: 'cx3', to: 'mg2', curve: -14 },
        { from: 'cx3', to: 'mg3', curve: 14 },

        { from: 'mg1', to: 'p1', curve: 0 },
        { from: 'mg2', to: 'p2', curve: 0 },
        { from: 'mg3', to: 'p3', curve: 0 }
      ],
      doors: [
        { id: 'd1', label: 'A1', y: 204, piles: ['p1'] },
        { id: 'd2', label: 'A2', y: 484, piles: ['p2', 'p3'] }
      ],
      floodgates: [
        {
          id: 'fg1',
          crossingId: 'cx1',
          gx: 462,
          gy: 218,
          exitX: 462,
          exitY: 354,
          interval: 20.0,
          offset: 7.0,
          warningDuration: 3.4,
          throttleRadius: 270,
          throttleDuration: 2.8,
          throttleFactor: 0.56,
          siltDuration: 9.0,
          integrityDamage: 4
        },
        {
          id: 'fg2',
          crossingId: 'cx2',
          gx: 462,
          gy: 418,
          exitX: 462,
          exitY: 558,
          interval: 22.0,
          offset: 13.0,
          warningDuration: 3.4,
          throttleRadius: 270,
          throttleDuration: 2.8,
          throttleFactor: 0.56,
          siltDuration: 9.0,
          integrityDamage: 4
        },
        {
          id: 'fg3',
          crossingId: 'cx3',
          gx: 780,
          gy: 320,
          exitX: 780,
          exitY: 460,
          interval: 24.0,
          offset: 19.0,
          warningDuration: 3.4,
          throttleRadius: 290,
          throttleDuration: 2.8,
          throttleFactor: 0.56,
          siltDuration: 9.0,
          integrityDamage: 4
        }
      ],
      gantry: { x: 210, y: 690, width: 840 }
    },

    /* ──────────────────────────────────────────────────────────
       LEVEL 3 — SILT LOCKS
       2 Ember Sources · 6 Switches · 3 Crossings · 3 Floodgates · 4 Piles · 2 Heavy Doors
       ────────────────────────────────────────────────────────── */
    {
      id: 3,
      name: 'SILT LOCKS',
      parTime: 70,
      empInterval: 8.6,
      empLockDuration: 6.0,
      empPylon: { x: 580, y: 88 },
      coolingFactor: 0.42,
      dredgeCooldown: 1.1,
      chargeRate: 25,
      decayRate: 4.0,
      nodes: [
        { id: 'src1', type: 'source', x: 108, y: 254, flow: 1.1, temp: 1.0, label: 'BOILER A' },
        { id: 'src2', type: 'source', x: 108, y: 526, flow: 1.1, temp: 1.0, label: 'BOILER B' },

        { id: 'sw1', type: 'switch', x: 226, y: 254, activeOut: 0 },
        { id: 'sw2', type: 'switch', x: 226, y: 526, activeOut: 1 },

        { id: 'sp1', type: 'split', x: 356, y: 168 },
        { id: 'cx1', type: 'crossing', x: 356, y: 390 },
        { id: 'sp2', type: 'split', x: 356, y: 612 },

        { id: 'sw3', type: 'switch', x: 520, y: 152, activeOut: 0 },
        { id: 'sw5', type: 'switch', x: 514, y: 326, activeOut: 1 },
        { id: 'sw6', type: 'switch', x: 514, y: 454, activeOut: 0 },
        { id: 'sw4', type: 'switch', x: 520, y: 626, activeOut: 1 },

        { id: 'cx2', type: 'crossing', x: 690, y: 244 },
        { id: 'cx3', type: 'crossing', x: 690, y: 536 },

        { id: 'mg1', type: 'merge', x: 848, y: 170 },
        { id: 'mg2', type: 'merge', x: 848, y: 318 },
        { id: 'mg3', type: 'merge', x: 848, y: 462 },
        { id: 'mg4', type: 'merge', x: 848, y: 610 },

        { id: 'p1', type: 'pile', x: 968, y: 170, doorId: 'd1', capacity: 100, label: 'U-1' },
        { id: 'p2', type: 'pile', x: 968, y: 318, doorId: 'd1', capacity: 100, label: 'U-2' },
        { id: 'p3', type: 'pile', x: 968, y: 462, doorId: 'd2', capacity: 100, label: 'L-1' },
        { id: 'p4', type: 'pile', x: 968, y: 610, doorId: 'd2', capacity: 100, label: 'L-2' }
      ],
      edges: [
        { from: 'src1', to: 'sw1', curve: 0 },
        { from: 'src2', to: 'sw2', curve: 0 },

        { from: 'sw1', to: 'sp1', outIndex: 0, curve: -18 },
        { from: 'sw1', to: 'cx1', outIndex: 1, curve: 18 },
        { from: 'sw2', to: 'cx1', outIndex: 0, curve: -18 },
        { from: 'sw2', to: 'sp2', outIndex: 1, curve: 18 },

        { from: 'sp1', to: 'sw3', curve: -12 },
        { from: 'sp1', to: 'cx2', curve: 12 },

        { from: 'cx1', to: 'sw5', curve: -14 },
        { from: 'cx1', to: 'sw6', curve: 14 },

        { from: 'sp2', to: 'cx3', curve: -12 },
        { from: 'sp2', to: 'sw4', curve: 12 },

        { from: 'sw3', to: 'mg1', outIndex: 0, curve: -14 },
        { from: 'sw3', to: 'cx2', outIndex: 1, curve: 12 },

        { from: 'sw5', to: 'cx2', outIndex: 0, curve: -14 },
        { from: 'sw5', to: 'mg2', outIndex: 1, curve: 16 },

        { from: 'sw6', to: 'mg3', outIndex: 0, curve: -16 },
        { from: 'sw6', to: 'cx3', outIndex: 1, curve: 14 },

        { from: 'sw4', to: 'cx3', outIndex: 0, curve: -12 },
        { from: 'sw4', to: 'mg4', outIndex: 1, curve: 14 },

        { from: 'cx2', to: 'mg1', curve: -14 },
        { from: 'cx2', to: 'mg2', curve: 14 },
        { from: 'cx3', to: 'mg3', curve: -14 },
        { from: 'cx3', to: 'mg4', curve: 14 },

        { from: 'mg1', to: 'p1', curve: 0 },
        { from: 'mg2', to: 'p2', curve: 0 },
        { from: 'mg3', to: 'p3', curve: 0 },
        { from: 'mg4', to: 'p4', curve: 0 }
      ],
      doors: [
        { id: 'd1', label: 'UPPER BULKHEAD', y: 244, piles: ['p1', 'p2'] },
        { id: 'd2', label: 'LOWER BULKHEAD', y: 536, piles: ['p3', 'p4'] }
      ],
      floodgates: [
        {
          id: 'fg1',
          crossingId: 'cx1',
          gx: 356,
          gy: 292,
          exitX: 356,
          exitY: 486,
          interval: 13.5,
          offset: 4.0,
          throttleRadius: 270,
          throttleDuration: 3.8,
          throttleFactor: 0.34,
          siltDuration: 12.5
        },
        {
          id: 'fg2',
          crossingId: 'cx2',
          gx: 690,
          gy: 142,
          exitX: 690,
          exitY: 344,
          interval: 12.8,
          offset: 8.8,
          throttleRadius: 315,
          throttleDuration: 4.1,
          throttleFactor: 0.32,
          siltDuration: 13.0
        },
        {
          id: 'fg3',
          crossingId: 'cx3',
          gx: 690,
          gy: 636,
          exitX: 690,
          exitY: 438,
          interval: 13.2,
          offset: 13.0,
          throttleRadius: 315,
          throttleDuration: 4.1,
          throttleFactor: 0.32,
          siltDuration: 13.0
        }
      ],
      gantry: { x: 200, y: 690, width: 840 }
    },

    /* ──────────────────────────────────────────────────────────
       LEVEL 4 — HYDRA CORE
       3 Ember Sources · 7 Switches · 4 Crossings · 3 Floodgates · 5 Piles · 3 Auxiliary Doors
       ────────────────────────────────────────────────────────── */
    {
      id: 4,
      name: 'HYDRA CORE',
      parTime: 86,
      empInterval: 7.6,
      empLockDuration: 5.8,
      empPylon: { x: 560, y: 86 },
      coolingFactor: 0.44,
      dredgeCooldown: 1.15,
      chargeRate: 25,
      decayRate: 4.4,
      nodes: [
        { id: 'src1', type: 'source', x: 108, y: 196, flow: 1.0, temp: 1.0, label: 'HEAD N' },
        { id: 'src2', type: 'source', x: 108, y: 390, flow: 1.12, temp: 1.0, label: 'HEAD C' },
        { id: 'src3', type: 'source', x: 108, y: 584, flow: 1.0, temp: 1.0, label: 'HEAD S' },

        { id: 'sw1', type: 'switch', x: 230, y: 196, activeOut: 0 },
        { id: 'sw2', type: 'switch', x: 230, y: 390, activeOut: 0 },
        { id: 'sw3', type: 'switch', x: 230, y: 584, activeOut: 1 },

        { id: 'sw4', type: 'switch', x: 382, y: 146, activeOut: 0 },
        { id: 'cx1', type: 'crossing', x: 382, y: 294 },
        { id: 'cx2', type: 'crossing', x: 382, y: 486 },
        { id: 'sw5', type: 'switch', x: 382, y: 632, activeOut: 1 },

        { id: 'sw6', type: 'switch', x: 534, y: 390, activeOut: 0 },

        { id: 'cx3', type: 'crossing', x: 646, y: 222 },
        { id: 'cx4', type: 'crossing', x: 646, y: 558 },

        { id: 'sw7', type: 'switch', x: 706, y: 390, activeOut: 0 },

        { id: 'mg1', type: 'merge', x: 846, y: 148 },
        { id: 'mg2', type: 'merge', x: 846, y: 268 },
        { id: 'mg3', type: 'merge', x: 846, y: 390 },
        { id: 'mg4', type: 'merge', x: 846, y: 512 },
        { id: 'mg5', type: 'merge', x: 846, y: 632 },

        { id: 'p1', type: 'pile', x: 968, y: 148, doorId: 'd1', capacity: 100, label: 'N-1' },
        { id: 'p2', type: 'pile', x: 968, y: 268, doorId: 'd1', capacity: 100, label: 'N-2' },
        { id: 'p3', type: 'pile', x: 968, y: 390, doorId: 'd2', capacity: 100, label: 'C-0' },
        { id: 'p4', type: 'pile', x: 968, y: 512, doorId: 'd3', capacity: 100, label: 'S-1' },
        { id: 'p5', type: 'pile', x: 968, y: 632, doorId: 'd3', capacity: 100, label: 'S-2' }
      ],
      edges: [
        { from: 'src1', to: 'sw1', curve: 0 },
        { from: 'src2', to: 'sw2', curve: 0 },
        { from: 'src3', to: 'sw3', curve: 0 },

        { from: 'sw1', to: 'sw4', outIndex: 0, curve: -14 },
        { from: 'sw1', to: 'cx1', outIndex: 1, curve: 14 },

        { from: 'sw2', to: 'cx1', outIndex: 0, curve: -16 },
        { from: 'sw2', to: 'cx2', outIndex: 1, curve: 16 },

        { from: 'sw3', to: 'cx2', outIndex: 0, curve: -14 },
        { from: 'sw3', to: 'sw5', outIndex: 1, curve: 14 },

        { from: 'sw4', to: 'mg1', outIndex: 0, curve: -12 },
        { from: 'sw4', to: 'cx3', outIndex: 1, curve: 12 },

        { from: 'cx1', to: 'cx3', curve: -16 },
        { from: 'cx1', to: 'sw6', curve: 16 },

        { from: 'cx2', to: 'sw6', curve: -16 },
        { from: 'cx2', to: 'cx4', curve: 16 },

        { from: 'sw5', to: 'cx4', outIndex: 0, curve: -12 },
        { from: 'sw5', to: 'mg5', outIndex: 1, curve: 12 },

        { from: 'sw6', to: 'mg3', outIndex: 0, curve: -68 },
        { from: 'sw6', to: 'sw7', outIndex: 1, curve: 26 },

        { from: 'cx3', to: 'mg1', curve: -14 },
        { from: 'cx3', to: 'mg2', curve: 12 },

        { from: 'sw7', to: 'mg2', outIndex: 0, curve: -18 },
        { from: 'sw7', to: 'mg4', outIndex: 1, curve: 18 },

        { from: 'cx4', to: 'mg4', curve: -12 },
        { from: 'cx4', to: 'mg5', curve: 14 },

        { from: 'mg1', to: 'p1', curve: 0 },
        { from: 'mg2', to: 'p2', curve: 0 },
        { from: 'mg3', to: 'p3', curve: 0 },
        { from: 'mg4', to: 'p4', curve: 0 },
        { from: 'mg5', to: 'p5', curve: 0 }
      ],
      doors: [
        { id: 'd1', label: 'NORTH GATE', y: 208, piles: ['p1', 'p2'] },
        { id: 'd2', label: 'CORE SEAL', y: 390, piles: ['p3'] },
        { id: 'd3', label: 'SOUTH GATE', y: 572, piles: ['p4', 'p5'] }
      ],
      floodgates: [
        {
          id: 'fg1',
          crossingId: 'cx1',
          gx: 318,
          gy: 224,
          exitX: 446,
          exitY: 364,
          interval: 12.6,
          offset: 3.6,
          throttleRadius: 270,
          throttleDuration: 3.8,
          throttleFactor: 0.34,
          siltDuration: 12.5
        },
        {
          id: 'fg2',
          crossingId: 'cx3',
          gx: 646,
          gy: 132,
          exitX: 646,
          exitY: 318,
          interval: 11.8,
          offset: 7.4,
          throttleRadius: 342,
          throttleDuration: 4.1,
          throttleFactor: 0.3,
          siltDuration: 13.5
        },
        {
          id: 'fg3',
          crossingId: 'cx4',
          gx: 646,
          gy: 646,
          exitX: 646,
          exitY: 462,
          interval: 12.2,
          offset: 11.0,
          throttleRadius: 342,
          throttleDuration: 4.1,
          throttleFactor: 0.3,
          siltDuration: 13.5
        }
      ],
      gantry: { x: 200, y: 692, width: 840 }
    }
  ];
})();
