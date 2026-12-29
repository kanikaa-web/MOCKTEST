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
       3 Ember Sources · 5 Switches · Center Baffle Piers · 4 Crossings and Floodgates
       4 Thermopiles · 2 Heavy Doors
       ────────────────────────────────────────────────────────── */
    {
      id: 3,
      name: 'SILT LOCKS',
      parTime: 82,
      empInterval: 8.2,
      empLockDuration: 5.2,
      empPylon: { x: 600, y: 86 },
      coolingFactor: 0.42,
      dredgeCooldown: 1.1,
      chargeRate: 14.2,
      decayRate: 4.0,
      coolantTempC: 12,
      bafflePiers: [
        { x: 560, y: 342, width: 42, height: 72 },
        { x: 560, y: 438, width: 42, height: 72 }
      ],
      nodes: [
        { id: 'src1', type: 'source', x: 108, y: 190, flow: 1.05, temp: 1.0, label: 'NORTH BOILER' },
        { id: 'src2', type: 'source', x: 108, y: 390, flow: 1.05, temp: 1.0, label: 'CENTER BOILER' },
        { id: 'src3', type: 'source', x: 108, y: 590, flow: 1.05, temp: 1.0, label: 'SOUTH BOILER' },

        { id: 'sw1', type: 'switch', x: 244, y: 190, activeOut: 1 },
        { id: 'sw2', type: 'switch', x: 244, y: 390, activeOut: 0 },
        { id: 'sw3', type: 'switch', x: 244, y: 590, activeOut: 0 },

        { id: 'cx1', type: 'crossing', x: 440, y: 278 },
        { id: 'cx2', type: 'crossing', x: 440, y: 502 },
        { id: 'sw4', type: 'switch', x: 605, y: 248, activeOut: 0 },
        { id: 'sw5', type: 'switch', x: 605, y: 532, activeOut: 0 },
        { id: 'cx3', type: 'crossing', x: 770, y: 272 },
        { id: 'cx4', type: 'crossing', x: 770, y: 508 },

        { id: 'mg1', type: 'merge', x: 858, y: 168 },
        { id: 'mg2', type: 'merge', x: 858, y: 316 },
        { id: 'mg3', type: 'merge', x: 858, y: 464 },
        { id: 'mg4', type: 'merge', x: 858, y: 612 },

        { id: 'p1', type: 'pile', x: 982, y: 168, doorId: 'd1', capacity: 100, label: 'T1' },
        { id: 'p2', type: 'pile', x: 982, y: 316, doorId: 'd1', capacity: 100, label: 'T2' },
        { id: 'p3', type: 'pile', x: 982, y: 464, doorId: 'd2', capacity: 100, label: 'T3' },
        { id: 'p4', type: 'pile', x: 982, y: 612, doorId: 'd2', capacity: 100, label: 'T4' }
      ],
      edges: [
        { from: 'src1', to: 'sw1', curve: 0 },
        { from: 'src2', to: 'sw2', curve: 0 },
        { from: 'src3', to: 'sw3', curve: 0 },

        { from: 'sw1', to: 'mg1', outIndex: 0, curve: -12 },
        { from: 'sw1', to: 'cx1', outIndex: 1, curve: 14 },
        { from: 'sw2', to: 'cx1', outIndex: 0, curve: -14 },
        { from: 'sw2', to: 'cx2', outIndex: 1, curve: 14 },
        { from: 'sw3', to: 'cx2', outIndex: 0, curve: -14 },
        { from: 'sw3', to: 'mg4', outIndex: 1, curve: 12 },

        { from: 'cx1', to: 'mg1', curve: -14 },
        { from: 'cx1', to: 'sw4', curve: 14 },
        { from: 'cx2', to: 'sw5', curve: -14 },
        { from: 'cx2', to: 'mg4', curve: 14 },

        { from: 'sw4', to: 'cx3', outIndex: 0, curve: -12 },
        { from: 'sw4', to: 'mg2', outIndex: 1, curve: 12 },
        { from: 'sw5', to: 'cx4', outIndex: 0, curve: -12 },
        { from: 'sw5', to: 'mg3', outIndex: 1, curve: 12 },

        { from: 'cx3', to: 'mg1', curve: -14 },
        { from: 'cx3', to: 'mg2', curve: 14 },
        { from: 'cx4', to: 'mg3', curve: -14 },
        { from: 'cx4', to: 'mg4', curve: 14 },

        { from: 'mg1', to: 'p1', curve: 0 },
        { from: 'mg2', to: 'p2', curve: 0 },
        { from: 'mg3', to: 'p3', curve: 0 },
        { from: 'mg4', to: 'p4', curve: 0 }
      ],
      doors: [
        { id: 'd1', label: 'UPPER BULKHEAD', y: 242, piles: ['p1', 'p2'] },
        { id: 'd2', label: 'LOWER BULKHEAD', y: 538, piles: ['p3', 'p4'] }
      ],
      floodgates: [
        {
          id: 'fg1',
          crossingId: 'cx1',
          gx: 440,
          gy: 210,
          exitX: 440,
          exitY: 346,
          interval: 20,
          offset: 6,
          warningDuration: 3.2,
          throttleRadius: 280,
          throttleDuration: 3.0,
          throttleFactor: 0.54,
          siltDuration: 10.5,
          integrityDamage: 4
        },
        {
          id: 'fg2',
          crossingId: 'cx2',
          gx: 440,
          gy: 430,
          exitX: 440,
          exitY: 574,
          interval: 22,
          offset: 12,
          warningDuration: 3.2,
          throttleRadius: 280,
          throttleDuration: 3.0,
          throttleFactor: 0.54,
          siltDuration: 10.5,
          integrityDamage: 4
        },
        {
          id: 'fg3',
          crossingId: 'cx3',
          gx: 770,
          gy: 198,
          exitX: 770,
          exitY: 344,
          interval: 24,
          offset: 18,
          warningDuration: 3.2,
          throttleRadius: 290,
          throttleDuration: 3.0,
          throttleFactor: 0.54,
          siltDuration: 10.5,
          integrityDamage: 4
        },
        {
          id: 'fg4',
          crossingId: 'cx4',
          gx: 770,
          gy: 434,
          exitX: 770,
          exitY: 582,
          interval: 26,
          offset: 24,
          warningDuration: 3.2,
          throttleRadius: 290,
          throttleDuration: 3.0,
          throttleFactor: 0.54,
          siltDuration: 10.5,
          integrityDamage: 4
        }
      ],
      gantry: { x: 200, y: 690, width: 840 }
    },

    /* ──────────────────────────────────────────────────────────
       LEVEL 4 — HYDRA CORE
       4 Ember Sources · 6 Switches · 4 Thermopiles · 3 Doors · 4 Floodgates
       ────────────────────────────────────────────────────────── */
    {
      id: 4,
      name: 'HYDRA CORE',
      parTime: 100,
      empInterval: 7.4,
      empLockDuration: 5.4,
      empPylon: { x: 640, y: 86 },
      coolingFactor: 0.44,
      dredgeCooldown: 1.15,
      chargeRate: 12,
      decayRate: 4.4,
      coolantTempC: 10,
      nodes: [
        { id: 'src1', type: 'source', x: 108, y: 154, flow: 1.0, temp: 1.0, label: 'HEAD N1' },
        { id: 'src2', type: 'source', x: 108, y: 290, flow: 1.0, temp: 1.0, label: 'HEAD N2' },
        { id: 'src3', type: 'source', x: 108, y: 430, flow: 1.0, temp: 1.0, label: 'HEAD S1' },
        { id: 'src4', type: 'source', x: 108, y: 568, flow: 1.0, temp: 1.0, label: 'HEAD S2' },

        { id: 'sw1', type: 'switch', x: 232, y: 154, activeOut: 1 },
        { id: 'sw2', type: 'switch', x: 232, y: 290, activeOut: 0 },
        { id: 'sw3', type: 'switch', x: 232, y: 430, activeOut: 0 },
        { id: 'sw4', type: 'switch', x: 232, y: 568, activeOut: 1 },

        { id: 'cx1', type: 'crossing', x: 425, y: 224 },
        { id: 'cx2', type: 'crossing', x: 425, y: 496 },
        { id: 'sw5', type: 'switch', x: 548, y: 270, activeOut: 0 },
        { id: 'sw6', type: 'switch', x: 548, y: 450, activeOut: 0 },
        { id: 'cx3', type: 'crossing', x: 685, y: 224 },
        { id: 'cx4', type: 'crossing', x: 685, y: 496 },

        { id: 'mg1', type: 'merge', x: 850, y: 154 },
        { id: 'mg2', type: 'merge', x: 850, y: 310 },
        { id: 'mg3', type: 'merge', x: 850, y: 466 },
        { id: 'mg4', type: 'merge', x: 850, y: 622 },

        { id: 'p1', type: 'pile', x: 976, y: 154, doorId: 'd1', capacity: 100, label: 'T1' },
        { id: 'p2', type: 'pile', x: 976, y: 310, doorId: 'd2', capacity: 100, label: 'T2' },
        { id: 'p3', type: 'pile', x: 976, y: 466, doorId: 'd2', capacity: 100, label: 'T3' },
        { id: 'p4', type: 'pile', x: 976, y: 622, doorId: 'd3', capacity: 100, label: 'T4' }
      ],
      edges: [
        { from: 'src1', to: 'sw1', curve: 0 },
        { from: 'src2', to: 'sw2', curve: 0 },
        { from: 'src3', to: 'sw3', curve: 0 },
        { from: 'src4', to: 'sw4', curve: 0 },

        { from: 'sw1', to: 'mg1', outIndex: 0, curve: -10 },
        { from: 'sw1', to: 'cx1', outIndex: 1, curve: 12 },
        { from: 'sw2', to: 'cx1', outIndex: 0, curve: -14 },
        { from: 'sw2', to: 'cx2', outIndex: 1, curve: 14 },
        { from: 'sw3', to: 'cx2', outIndex: 0, curve: -14 },
        { from: 'sw3', to: 'mg4', outIndex: 1, curve: 12 },
        { from: 'sw4', to: 'cx3', outIndex: 0, curve: -18 },
        { from: 'sw4', to: 'cx4', outIndex: 1, curve: 18 },

        { from: 'cx1', to: 'mg1', curve: -14 },
        { from: 'cx1', to: 'sw5', curve: 14 },
        { from: 'cx2', to: 'sw6', curve: -14 },
        { from: 'cx2', to: 'mg4', curve: 14 },

        { from: 'sw5', to: 'cx3', outIndex: 0, curve: -12 },
        { from: 'sw5', to: 'mg2', outIndex: 1, curve: 12 },
        { from: 'sw6', to: 'cx4', outIndex: 0, curve: -12 },
        { from: 'sw6', to: 'mg3', outIndex: 1, curve: 12 },

        { from: 'cx3', to: 'mg1', curve: -14 },
        { from: 'cx3', to: 'mg2', curve: 14 },
        { from: 'cx4', to: 'mg3', curve: -14 },
        { from: 'cx4', to: 'mg4', curve: 14 },

        { from: 'mg1', to: 'p1', curve: 0 },
        { from: 'mg2', to: 'p2', curve: 0 },
        { from: 'mg3', to: 'p3', curve: 0 },
        { from: 'mg4', to: 'p4', curve: 0 }
      ],
      doors: [
        { id: 'd1', label: 'A1', y: 154, piles: ['p1'] },
        { id: 'd2', label: 'A2', y: 388, piles: ['p2', 'p3'] },
        { id: 'd3', label: 'A3', y: 622, piles: ['p4'] }
      ],
      floodgates: [
        {
          id: 'fg1',
          crossingId: 'cx1',
          gx: 425,
          gy: 156,
          exitX: 425,
          exitY: 292,
          interval: 18,
          offset: 5,
          warningDuration: 3.2,
          throttleRadius: 300,
          throttleDuration: 3.2,
          throttleFactor: 0.52,
          siltDuration: 11,
          integrityDamage: 4
        },
        {
          id: 'fg2',
          crossingId: 'cx2',
          gx: 425,
          gy: 428,
          exitX: 425,
          exitY: 564,
          interval: 20,
          offset: 10,
          warningDuration: 3.2,
          throttleRadius: 300,
          throttleDuration: 3.2,
          throttleFactor: 0.52,
          siltDuration: 11,
          integrityDamage: 4
        },
        {
          id: 'fg3',
          crossingId: 'cx3',
          gx: 685,
          gy: 156,
          exitX: 685,
          exitY: 292,
          interval: 22,
          offset: 15,
          warningDuration: 3.2,
          throttleRadius: 310,
          throttleDuration: 3.2,
          throttleFactor: 0.52,
          siltDuration: 11,
          integrityDamage: 4
        },
        {
          id: 'fg4',
          crossingId: 'cx4',
          gx: 685,
          gy: 428,
          exitX: 685,
          exitY: 564,
          interval: 24,
          offset: 20,
          warningDuration: 3.2,
          throttleRadius: 310,
          throttleDuration: 3.2,
          throttleFactor: 0.52,
          siltDuration: 11,
          integrityDamage: 4
        }
      ],
      gantry: { x: 200, y: 690, width: 840 }
    }
  ];
})();
