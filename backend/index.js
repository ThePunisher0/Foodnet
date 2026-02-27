require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = 3000;
const JWT_SECRET = 'supersecretkey123'; // Hardcoded for simplicity since it's an assignment

let dbConnection;

function decryptPassword(text) {
  if (!text) return '';
  const parts = text.split(':');
  const iv = Buffer.from(parts.shift(), 'hex');
  const encryptedText = Buffer.from(parts.join(':'), 'hex');
  const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(process.env.DB_ENCRYPTION_KEY, 'hex'), iv);
  let decrypted = decipher.update(encryptedText);
  decrypted = Buffer.concat([decrypted, decipher.final()]);
  return decrypted.toString();
}

async function initDB() {
  try {
    dbConnection = await mysql.createPool({
      host: process.env.DB_HOST,
      user: process.env.DB_USER,
      password: decryptPassword(process.env.DB_PASSWORD_ENCRYPTED),
      database: process.env.DB_DATABASE,
      port: parseInt(process.env.DB_PORT || '3306', 10),
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });
    console.log('Connected to AWS RDS database');
  } catch (error) {
    console.error('Error connecting to database:', error);
  }
}

initDB();

// Middleware to verify JWT token
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (token == null) return res.sendStatus(401);

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
}

// 1. Auth Endpoint
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    // Hardcoded logic since the `user_profiles` table is empty in the DB provided.
    if (username === 'admin' && password === 'admin') {
      const user = { id: 1, username: 'admin', firstname: 'Admin' };
      const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '1h' });
      return res.json({ token, user });
    } else {
      return res.status(401).json({ message: 'Invalid credentials' });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// 2. Fetch Products
app.get('/api/products', authenticateToken, async (req, res) => {
  try {
    const searchTerm = req.query.search || '';
    
    let query = `
      SELECT p.id as productid, p.product_name as productname, p.variant_type as varianttype, d.document_url
      FROM products p
      LEFT JOIN (
        SELECT productId, MAX(document_url) as document_url 
        FROM productdocuments 
        GROUP BY productId
      ) d ON p.id = d.productId
    `;
    let params = [];
    
    if (searchTerm) {
      query += ' WHERE p.product_name LIKE ? OR p.variant_type LIKE ?';
      params.push(`%${searchTerm}%`, `%${searchTerm}%`);
    }

    query += ' ORDER BY p.id DESC';

    const [rows] = await dbConnection.query(query, params);
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error fetching products' });
  }
});

// 3. Update Variant Type
app.put('/api/products/:id/variant', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { variantType } = req.body;

    const [result] = await dbConnection.query(
      'UPDATE products SET variant_type = ? WHERE id = ?',
      [variantType, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json({ message: 'Variant type updated successfully', productid: id, varianttype: variantType });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error updating product' });
  }
});

// --- PHASE 2 CATALOGUE APIS ---

// Fetch product catalogue for a given product (includes embedded sizevariants JSON)
app.get('/api/products/:id/catalogue', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await dbConnection.query(
      'SELECT id, is_active, size, product_base_rate, product_tax_rate, product_mrp, min_order_qty, sizeUomId, saleUomId, sizevariants FROM prodctlgprods WHERE productId = ? LIMIT 1',
      [id]
    );
    if (!rows[0]) { res.json(null); return; }
    const row = rows[0];
    // Parse sizevariants if stored as a string
    if (typeof row.sizevariants === 'string') {
      try { row.sizevariants = JSON.parse(row.sizevariants); } catch { row.sizevariants = []; }
    }
    if (!Array.isArray(row.sizevariants)) row.sizevariants = [];
    console.log(`[Catalogue] productId=${id}, sizevariants count=${row.sizevariants.length}`);
    res.json(row);
  } catch (error) {
    console.error('Error fetching catalogue:', error);
    res.status(500).json({ message: 'Server error fetching catalogue' });
  }
});

// Update product catalogue
app.put('/api/products/catalogue/:catalogId', authenticateToken, async (req, res) => {
  try {
    const { catalogId } = req.params;
    const { is_active, size, product_base_rate, product_tax_rate, product_mrp, min_order_qty, sizeUomId, saleUomId } = req.body;
    
    await dbConnection.query(
      `UPDATE prodctlgprods 
       SET is_active=?, size=?, product_base_rate=?, product_tax_rate=?, product_mrp=?, min_order_qty=?, sizeUomId=?, saleUomId=?
       WHERE id=?`,
      [is_active, size, product_base_rate, product_tax_rate, product_mrp, min_order_qty, sizeUomId, saleUomId, catalogId]
    );
    res.json({ message: 'Catalogue updated successfully' });
  } catch (error) {
    console.error('Error updating catalogue:', error);
    res.status(500).json({ message: 'Server error updating catalogue' });
  }
});

// Fetch size variants for a given catalogue
app.get('/api/products/catalogue/:catalogId/variants', authenticateToken, async (req, res) => {
  try {
    const { catalogId } = req.params;
    const [rows] = await dbConnection.query(
      'SELECT id, is_active, size_uom, product_base_rate, product_tax_rate, product_mrp FROM sizevariants WHERE variantproductId = ?',
      [catalogId]
    );
    res.json(rows);
  } catch (error) {
    console.error('Error fetching variants:', error);
    res.status(500).json({ message: 'Server error fetching size variants' });
  }
});

// Update specific size variant
app.put('/api/products/catalogue/variant/:variantId', authenticateToken, async (req, res) => {
  try {
    const { variantId } = req.params;
    const { is_active, size_uom, product_base_rate, product_tax_rate, product_mrp } = req.body;

    await dbConnection.query(
      `UPDATE sizevariants 
       SET is_active=?, size_uom=?, product_base_rate=?, product_tax_rate=?, product_mrp=? 
       WHERE id=?`,
      [is_active, size_uom, product_base_rate, product_tax_rate, product_mrp, variantId]
    );
    res.json({ message: 'Variant updated successfully' });
  } catch (error) {
    console.error('Error updating variant:', error);
    res.status(500).json({ message: 'Server error updating size variant' });
  }
});

// Fetch all UOMs to populate dropdowns
app.get('/api/uoms', authenticateToken, async (req, res) => {
  try {
    const [rows] = await dbConnection.query('SELECT id, unit_name, unit FROM uoms ORDER BY unit_name ASC');
    res.json(rows);
  } catch (error) {
    console.error('Error fetching UOMs:', error);
    res.status(500).json({ message: 'Server error fetching UOMs' });
  }
});

// --- UNIFIED HIERARCHY ENDPOINT ---
// PUT /api/products/:id/hierarchy
// Accepts: { product, catalogue, sizeVariants[] }
// Handles product update, catalogue update, and variant INSERT/UPDATE/DELETE
app.put('/api/products/:id/hierarchy', authenticateToken, async (req, res) => {
  const { id } = req.params;
  const { product: productPayload, catalogue: cataloguePayload, sizeVariants } = req.body;

  const conn = await dbConnection.getConnection();
  try {
    await conn.beginTransaction();

    // 1. Update product record
    if (productPayload) {
      await conn.query(
        'UPDATE products SET product_name = ?, variant_type = ?, sizeUomId = ?, saleUomId = ? WHERE id = ?',
        [productPayload.productname || '', productPayload.variant_type || '', productPayload.sizeUomId || null, productPayload.saleUomId || null, id]
      );
    }

    // 2. Update prodctlgprods record
    if (cataloguePayload && cataloguePayload.id) {
      const hasVariants = Array.isArray(sizeVariants) && sizeVariants.length > 0;
      // When variants exist, nullify catalogue-level pricing (it lives on variants)
      const catBase = hasVariants ? null : (cataloguePayload.product_base_rate ?? null);
      const catMrp  = hasVariants ? null : (cataloguePayload.product_mrp ?? null);
      const catTax  = hasVariants ? null : (cataloguePayload.product_tax_rate ?? null);

      await conn.query(
        `UPDATE prodctlgprods 
         SET is_active=?, size=?, product_base_rate=?, product_tax_rate=?, product_mrp=?, 
             min_order_qty=?, sizeUomId=?, saleUomId=?
         WHERE id=?`,
        [
          cataloguePayload.is_active ? 1 : 0,
          cataloguePayload.size || null,
          catBase, catTax, catMrp,
          cataloguePayload.min_order_qty || null,
          cataloguePayload.sizeUomId || null,
          cataloguePayload.saleUomId || null,
          cataloguePayload.id
        ]
      );
    }

    // sizeVariants are saved as a JSON array inside prodctlgprods.sizevariants (done above)

    // 3. Update productdocuments mapping (Upsert or Delete)
    if (productPayload) {
      if (productPayload.document_url) {
        // Check if a document record already exists for this productId
        const [existingDocs] = await conn.query(
          'SELECT id FROM productdocuments WHERE productId = ? LIMIT 1',
          [id]
        );

        if (existingDocs.length > 0) {
          const docId = existingDocs[0].id;
          // UPDATE existing record explicitly
          await conn.query(
            'UPDATE productdocuments SET document_url = ?, updatedAt = DATE_ADD(UTC_TIMESTAMP(), INTERVAL \'5:30\' HOUR_MINUTE) WHERE id = ?',
            [productPayload.document_url, docId]
          );
          // DELETE any accidental duplicate rows that got created before the fix
          await conn.query(
            'DELETE FROM productdocuments WHERE productId = ? AND id != ?',
            [id, docId]
          );
        } else {
          // INSERT new record
          await conn.query(
             `INSERT INTO productdocuments 
              (document_id, productId, document_url, document_usage, document_exist, createdBy, updatedBy, createdAt, updatedAt, tenantId) 
              VALUES (?, ?, ?, 'itemcard', 1, 'system', 'system', DATE_ADD(UTC_TIMESTAMP(), INTERVAL '5:30' HOUR_MINUTE), DATE_ADD(UTC_TIMESTAMP(), INTERVAL '5:30' HOUR_MINUTE), 1)`,
            [id, id, productPayload.document_url]
          );
        }
      } else if (productPayload.document_url === null || productPayload.document_url === '') {
        // If it's explicitly null or empty string, they deleted it on the UI
        await conn.query('DELETE FROM productdocuments WHERE productId = ?', [id]);
      }
    }

    await conn.commit();
    res.json({ message: 'Product hierarchy updated successfully' });
  } catch (error) {
    await conn.rollback();
    console.error('Error in hierarchy update:', error);
    res.status(500).json({ message: 'Failed to update product hierarchy', error: String(error) });
  } finally {
    conn.release();
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
