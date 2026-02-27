const mysql = require('mysql2/promise');

async function testConnection() {
  try {
    const connection = await mysql.createConnection({
      host: 'foodnet.cfoewg6ygc0r.ap-south-1.rds.amazonaws.com',
      user: 'admin',
      password: 'Foodnet2020',
      database: 'foodnetbuyersellerdb',
      port: 3306
    });

    console.log('Connected to foodnetbuyersellerdb successfully.');

    const [tables] = await connection.query('SHOW TABLES');
    console.log('Tables in foodnetbuyersellerdb:', tables);

    // If we find product or user tables, let's describe them
    for (let tableObj of tables) {
      const tableName = Object.values(tableObj)[0];
      if (tableName.toLowerCase().includes('product') || tableName.toLowerCase().includes('user') || tableName.toLowerCase().includes('admin')) {
         const [columns] = await connection.query(`DESCRIBE ${tableName}`);
         console.log(`\nColumns for ${tableName}:`, columns);
      }
    }

    await connection.end();
  } catch (error) {
    console.error('Connection to foodnetbuyersellerdb failed:', error.message);
  }
}

testConnection();
