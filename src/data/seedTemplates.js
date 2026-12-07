// Starter build packages made from the demo catalog. Advisors can edit, delete or add their own.
export const SEED_TEMPLATES = [
  {
    id: 'tpl-37-stage2',
    name: '37-inch Stage 2',
    description: '3.5" lift, 37s on Method wheels, stubby bumper and winch. Add shocks and gears.',
    platforms: ['jl4'],
    items: [
      { partId: 'tfx-1613000', qty: 1 },
      { partId: 'method-mr70179050512n', qty: 5 },
      { partId: 'bfg-41725', qty: 5 },
      { partId: 'arb-3450450', qty: 1 },
      { partId: 'warn-103253', qty: 1 },
    ],
    custom: [{ id: 'tpl-align', desc: 'Alignment and test drive', price: 0, laborHrs: 1.5, qty: 1 }],
  },
  {
    id: 'tpl-overland-jl',
    name: 'Overland JL',
    description: 'Roof rack, sliders, rear bumper and a light bar on the stance from Stage 2.',
    platforms: ['jl4'],
    items: [
      { partId: 'tfx-1613000', qty: 1 },
      { partId: 'method-mr70179050512n', qty: 5 },
      { partId: 'bfg-41725', qty: 5 },
      { partId: 'rse-bd-ss-301-jl4', qty: 1 },
      { partId: 'rse-rb-f-101-jl', qty: 1 },
      { partId: 'fr-krjw036t', qty: 1 },
      { partId: 'bd-704003', qty: 1 },
    ],
    custom: [],
  },
]
