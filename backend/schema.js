const mysql = require('mysql2/promise');
const fs = require('fs');
async function run() {
  try {
    const conn = await mysql.createConnection({
      host: 'foodnet.cfoewg6ygc0r.ap-south-1.rds.amazonaws.com', user: 'admin', password: 'Foodnet2020', database: 'foodnetbuyersellerdb', port: 3306
    });

    let out = '';
    const tablesToCheck = ['prodctlgprods', 'productcatalogs', 'sizevariants', 'uoms'];
    
    for (const t of tablesToCheck) {
      try {
        const [cols] = await conn.query(`SHOW COLUMNS FROM ${t}`);
        out += `--- ${t.toUpperCase()} ---\n` + cols.map(c => c.Field).join(', ') + '\n\n';
      } catch(e) {}
    }

    fs.writeFileSync('schema_output3.txt', out);
    process.exit(0);
  } catch(e) {
    console.error(e);
    process.exit(1);
  }
}
run();
