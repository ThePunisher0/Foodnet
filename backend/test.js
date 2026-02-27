const mysql = require('mysql2/promise');
async function run() {
  try {
    const conn = await mysql.createConnection({host: 'foodnet.cfoewg6ygc0r.ap-south-1.rds.amazonaws.com', user: 'admin', password: 'Foodnet2020', database: 'foodnetbuyersellerdb', port: 3306});
    const [rows] = await conn.query('SELECT DISTINCT variant_type FROM products');
    console.log(rows);
    process.exit(0);
  } catch(e) {
    console.error(e);
    process.exit(1);
  }
}
run();
