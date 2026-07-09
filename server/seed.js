// Seeds sample data for demo/testing. Safe to re-run: it only inserts when
// the tables are empty. Replace with the real staff list and logbook items.
import { db } from './db.js';

const empCount = db.prepare('SELECT COUNT(*) AS c FROM employees').get().c;
if (empCount === 0) {
  const ins = db.prepare(
    'INSERT INTO employees (name, role, hourly_rate, pin, shift_start, shift_end) VALUES (?, ?, ?, ?, ?, ?)'
  );
  ins.run('Ana Reyes', 'Cashier', 80, '1111', '10:00', '18:00');
  ins.run('Ben Santos', 'Cook', 90, '2222', '10:00', '18:00');
  ins.run('Carla Dizon', 'Cook', 90, '3333', '14:00', '22:30');
  ins.run('Dario Lim', 'Rider', 75, '4444', null, null);
  console.log('Seeded 4 sample employees (PINs 1111–4444).');
} else {
  console.log(`Employees table already has ${empCount} rows — skipped.`);
}

const itemCount = db.prepare('SELECT COUNT(*) AS c FROM inventory_items').get().c;
if (itemCount === 0) {
  const ins = db.prepare(
    'INSERT INTO inventory_items (name, unit, current_qty, reorder_threshold) VALUES (?, ?, ?, ?)'
  );
  ins.run('Burger patties', 'pc', 120, 40);
  ins.run('Burger buns', 'pc', 100, 40);
  ins.run('Cheese slices', 'pc', 80, 30);
  ins.run('Lettuce', 'kg', 3, 1);
  ins.run('Tomatoes', 'kg', 4, 1.5);
  ins.run('Cooking oil', 'L', 10, 4);
  ins.run('Fries (frozen)', 'kg', 15, 5);
  ins.run('Softdrinks (cans)', 'pc', 48, 24);
  console.log('Seeded 8 sample inventory items.');
} else {
  console.log(`Inventory table already has ${itemCount} rows — skipped.`);
}
