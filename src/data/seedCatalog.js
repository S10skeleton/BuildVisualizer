// Demo catalog: real parts for a 2018+ Jeep Wrangler JL Unlimited (4-door).
// Prices are retail listings checked Dec 2026 (source in sourceUrl) and are placeholders
// for the shop's own pricing. Labor hours are rough estimates; set real ones in Catalog.
// Product photos are left empty on purpose: add the shop's licensed/dealer images in Catalog.

export { PLATFORMS } from '../../shared/vehicles'

export const SEED_CATALOG = [
  {
    id: 'tfx-1613000', sku: '1613000', brand: 'TeraFlex', name: 'Sport ST3 3.5" Suspension Lift (no shocks)',
    category: 'lift', fitment: ['jl4'], price: 1540.96, laborHrs: 8, qty: 1,
    specs: { liftIn: 3.5 },
    needs: ['shocks'], needsNote: 'This TeraFlex kit ships without shocks. Add shocks for 3.5" of lift, or note that the customer is reusing theirs (not recommended).',
    renderHint: 'Raises the vehicle; the lift itself is mostly hidden, so show it through ride height and visible red-and-black TeraFlex coil springs behind the wheels if visible',
    sourceUrl: 'https://www.quadratec.com/products/teraflex-sport-st3-3.5-inch-suspension-lift-jeep-wrangler-unlimited-jl-4-door-3.6l-2.0l-1613000',
  },
  {
    id: 'method-mr70179050512n', sku: 'MR70179050512N', brand: 'Method Race Wheels', name: 'MR701 Trail Series 17x9 Matte Black',
    category: 'wheels', fitment: ['jl4'], price: 409, laborHrs: 0.25, qty: 5,
    specs: { wheelSize: '17x9, -12mm offset', finish: 'matte black, 6-spoke with bead-grip ring' },
    renderHint: 'Six straight spokes, matte black, with a raised bead-grip ring around the lip',
    sourceUrl: 'https://www.quadratec.com/p/method-race-wheels/trail-series-701-wheel-wrangler-jl-jk/17x9-black-mr70179050512n',
  },
  {
    id: 'bfg-41725', sku: '41725', brand: 'BFGoodrich', name: 'All-Terrain T/A KO3 37x12.50R17 LR C',
    category: 'tires', fitment: ['jl4', 'any'], price: 538.88, laborHrs: 0.3, qty: 5,
    specs: { tireSize: '37x12.50R17' },
    renderHint: 'Aggressive all-terrain tread with raised white BFGoodrich sidewall lettering facing out only if the reference shows it',
    sourceUrl: 'https://www.tires-easy.com/37-12.5-17/bf-goodrich-tires/all-terrain-ta-ko3/tirecode/41725',
  },
  {
    id: 'arb-3450450', sku: '3450450', brand: 'ARB', name: 'Classic Stubby Front Bumper',
    category: 'bumper_front', fitment: ['jl4', 'jl2'], price: 895.95, laborHrs: 3, qty: 1,
    specs: { winchMount: true },
    renderHint: 'Replaces the factory front bumper; short stubby steel bumper ending inside the tires, black textured powder coat, with a center winch mount',
    sourceUrl: 'https://www.quadratec.com/products/arb-deluxe-stubby-front-bumper-jeep-wrangler-jl',
  },
  {
    id: 'warn-103253', sku: '103253', brand: 'WARN', name: 'VR EVO 10-S Winch, synthetic rope',
    category: 'winch', fitment: ['jl4', 'any'], price: 949.99, laborHrs: 1.5, qty: 1,
    renderHint: 'Mounted in the center of the front bumper; black winch drum with gray/black synthetic rope and an aluminum hawse fairlead with a hook',
    sourceUrl: 'https://www.justforjeeps.com/warn-vr-evo-10-s.html',
  },
  {
    id: 'bd-704003', sku: '70-4003', brand: 'Baja Designs', name: 'S8 40" LED Light Bar, Driving/Combo',
    category: 'lights_roof', fitment: ['jl4', 'any'], price: 1129.95, laborHrs: 2.5, qty: 1,
    renderHint: 'Single-row 40 inch black LED bar mounted on brackets at the top of the windshield frame, lights off',
    sourceUrl: 'https://www.quadratec.com/products/baja-designs-s8-led-light-bar-40-inch-driving-combo-beam-white-704003',
  },
  {
    id: 'rse-bd-ss-301-jl4', sku: 'BD-SS-301-JL4', brand: 'Rock Slide Engineering', name: 'Gen III Step Sliders (2024-25)',
    category: 'sliders', fitment: ['jl4'], years: { from: 2024 }, price: 2309.99, laborHrs: 2.5, qty: 1,
    renderHint: 'Black tubular rock sliders under both doors with a flat step; on the Gen III the step folds up flush when parked, show it folded up',
    sourceUrl: 'https://www.quadratec.com/products/rock-slide-engineering-gen-iii-step-sliders-wrangler-jl-unlimited-bd-dd-300-jl4-24-25-wrangler-jl-4-door-bd-ss-300-jl4',
  },
  {
    id: 'rse-rb-f-101-jl', sku: 'RB-F-101-JL', brand: 'Rock Slide Engineering', name: 'Rigid Series Full Rear Bumper',
    category: 'bumper_rear', fitment: ['jl4'], price: 1099.99, laborHrs: 2, qty: 1,
    renderHint: 'Full-width black textured steel rear bumper replacing the factory one, with a receiver hitch; keep the factory tailgate-mounted spare',
    sourceUrl: 'https://www.quadratec.com/p/rock-slide-engineering/rigid-series-full-rear-bumper-wrangler-jl-rb-f-101-jl',
  },
  {
    id: 'fr-krjw036t', sku: 'KRJW036T', brand: 'Front Runner', name: 'Extreme Slimline II Roof Rack Kit',
    category: 'rack', fitment: ['jl4'], price: 2699, laborHrs: 2.5, qty: 1,
    renderHint: 'Flat, low-profile black aluminum platform rack covering the full hardtop, mounted on side rails, slotted slats',
    sourceUrl: 'https://www.quadratec.com/products/front-runner-extreme-slimline-ii-roof-rack-kit-wrangler-jl-4-door-krjw036t',
  },
]
