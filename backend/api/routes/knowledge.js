const express = require('express');
const Joi = require('joi');
const { v4: uuidv4 } = require('uuid');

const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { query } = require('../config/database');
const logger = require('../utils/logger');

const router = express.Router();

// Validation schemas
const createKnowledgeSchema = Joi.object({
  title: Joi.string().required().max(500),
  content: Joi.string().required(),
  content_type: Joi.string().valid('faq', 'product_info', 'policy', 'procedure').default('faq'),
  category: Joi.string().max(100).optional(),
  tags: Joi.array().items(Joi.string()).optional(),
  source_url: Joi.string().uri().optional()
});

const updateKnowledgeSchema = Joi.object({
  title: Joi.string().max(500).optional(),
  content: Joi.string().optional(),
  content_type: Joi.string().valid('faq', 'product_info', 'policy', 'procedure').optional(),
  category: Joi.string().max(100).optional(),
  tags: Joi.array().items(Joi.string()).optional(),
  source_url: Joi.string().uri().optional(),
  is_active: Joi.boolean().optional()
});

const searchSchema = Joi.object({
  query: Joi.string().required().min(2),
  limit: Joi.number().integer().min(1).max(50).default(10),
  category: Joi.string().optional(),
  content_type: Joi.string().optional(),
  threshold: Joi.number().min(0).max(1).default(0.7)
});

// GET /api/knowledge - Get knowledge base entries
router.get('/', asyncHandler(async (req, res) => {
  const { 
    category, 
    content_type, 
    active, 
    tags, 
    limit = 20, 
    offset = 0,
    search 
  } = req.query;

  let whereClause = '1=1';
  const queryParams = [];

  if (category) {
    whereClause += ' AND category = $' + (queryParams.length + 1);
    queryParams.push(category);
  }

  if (content_type) {
    whereClause += ' AND content_type = $' + (queryParams.length + 1);
    queryParams.push(content_type);
  }

  if (active !== undefined) {
    whereClause += ' AND is_active = $' + (queryParams.length + 1);
    queryParams.push(active === 'true');
  }

  if (tags) {
    whereClause += ' AND tags && $' + (queryParams.length + 1);
    queryParams.push(tags.split(','));
  }

  if (search) {
    whereClause += ' AND (title ILIKE $' + (queryParams.length + 1) + ' OR content ILIKE $' + (queryParams.length + 2) + ')';
    queryParams.push(`%${search}%`, `%${search}%`);
  }

  const knowledgeQuery = `
    SELECT 
      id, title, content, content_type, category, tags, 
      is_active, source_url, last_updated, created_at,
      LENGTH(content) as content_length
    FROM knowledge_base
    WHERE ${whereClause}
    ORDER BY last_updated DESC
    LIMIT $${queryParams.length + 1} OFFSET $${queryParams.length + 2}
  `;

  queryParams.push(parseInt(limit), parseInt(offset));

  const result = await query(knowledgeQuery, queryParams);

  // Get total count for pagination
  const countQuery = `SELECT COUNT(*) FROM knowledge_base WHERE ${whereClause}`;
  const countResult = await query(countQuery, queryParams.slice(0, -2));

  res.json({
    success: true,
    data: {
      entries: result.rows,
      pagination: {
        limit: parseInt(limit),
        offset: parseInt(offset),
        total: parseInt(countResult.rows[0].count)
      }
    }
  });
}));

// GET /api/knowledge/categories - Get all categories
router.get('/categories', asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT 
      category,
      COUNT(*) as entry_count,
      content_type
    FROM knowledge_base 
    WHERE is_active = true AND category IS NOT NULL
    GROUP BY category, content_type
    ORDER BY category
  `);

  // Group by category
  const categories = {};
  result.rows.forEach(row => {
    if (!categories[row.category]) {
      categories[row.category] = {
        name: row.category,
        total_entries: 0,
        content_types: {}
      };
    }
    categories[row.category].total_entries += parseInt(row.entry_count);
    categories[row.category].content_types[row.content_type] = parseInt(row.entry_count);
  });

  res.json({
    success: true,
    data: {
      categories: Object.values(categories)
    }
  });
}));

// GET /api/knowledge/:id - Get knowledge entry by ID
router.get('/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)) {
    throw new AppError('Invalid knowledge entry ID format', 400, 'INVALID_ID');
  }

  const result = await query('SELECT * FROM knowledge_base WHERE id = $1', [id]);

  if (result.rows.length === 0) {
    throw new AppError('Knowledge entry not found', 404, 'ENTRY_NOT_FOUND');
  }

  res.json({
    success: true,
    data: {
      entry: result.rows[0]
    }
  });
}));

// POST /api/knowledge/search - Semantic search in knowledge base
router.post('/search', asyncHandler(async (req, res) => {
  const { error, value } = searchSchema.validate(req.body);
  if (error) throw new AppError(error.details[0].message, 400, 'VALIDATION_ERROR');

  const { query: searchQuery, limit, category, content_type, threshold } = value;

  try {
    // For now, implement basic text search
    // TODO: Replace with vector similarity search when embeddings are implemented
    let whereClause = `is_active = true AND (
      title ILIKE $1 OR 
      content ILIKE $1 OR 
      array_to_string(tags, ' ') ILIKE $1
    )`;
    const queryParams = [`%${searchQuery}%`];

    if (category) {
      whereClause += ' AND category = $' + (queryParams.length + 1);
      queryParams.push(category);
    }

    if (content_type) {
      whereClause += ' AND content_type = $' + (queryParams.length + 1);
      queryParams.push(content_type);
    }

    const searchResultQuery = `
      SELECT 
        id, title, content, content_type, category, tags, source_url,
        -- Calculate basic relevance score
        (
          CASE 
            WHEN title ILIKE $1 THEN 1.0
            WHEN content ILIKE $1 THEN 0.8
            WHEN array_to_string(tags, ' ') ILIKE $1 THEN 0.6
            ELSE 0.5
          END
        ) as relevance_score,
        LENGTH(content) as content_length
      FROM knowledge_base
      WHERE ${whereClause}
      ORDER BY relevance_score DESC, last_updated DESC
      LIMIT $${queryParams.length + 1}
    `;

    queryParams.push(limit);

    const result = await query(searchResultQuery, queryParams);

    // Filter by threshold
    const filteredResults = result.rows.filter(row => row.relevance_score >= threshold);

    logger.info('Knowledge base search performed', {
      query: searchQuery,
      resultsFound: filteredResults.length,
      category,
      content_type
    });

    res.json({
      success: true,
      data: {
        results: filteredResults,
        query: searchQuery,
        total_results: filteredResults.length,
        search_params: { category, content_type, threshold }
      }
    });

  } catch (searchError) {
    logger.error('Knowledge search error:', searchError);
    throw new AppError('Search failed', 500, 'SEARCH_ERROR');
  }
}));

// POST /api/knowledge - Create new knowledge entry
router.post('/', asyncHandler(async (req, res) => {
  const { error, value } = createKnowledgeSchema.validate(req.body);
  if (error) throw new AppError(error.details[0].message, 400, 'VALIDATION_ERROR');

  const { title, content, content_type, category, tags, source_url } = value;
  const entryId = uuidv4();

  // TODO: Generate embedding for the content
  // const embedding = await generateEmbedding(content);

  const result = await query(`
    INSERT INTO knowledge_base (
      id, title, content, content_type, category, tags, source_url, last_updated
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
    RETURNING *
  `, [entryId, title, content, content_type, category, tags || [], source_url]);

  logger.info('Knowledge entry created', {
    entryId,
    title,
    content_type,
    category
  });

  res.status(201).json({
    success: true,
    data: {
      entry: result.rows[0]
    }
  });
}));

// PUT /api/knowledge/:id - Update knowledge entry
router.put('/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { error, value } = updateKnowledgeSchema.validate(req.body);
  if (error) throw new AppError(error.details[0].message, 400, 'VALIDATION_ERROR');

  const { title, content, content_type, category, tags, source_url, is_active } = value;

  // Build dynamic update query
  const updateFields = [];
  const queryParams = [];
  let paramCount = 1;

  if (title !== undefined) {
    updateFields.push(`title = $${paramCount}`);
    queryParams.push(title);
    paramCount++;
  }

  if (content !== undefined) {
    updateFields.push(`content = $${paramCount}`);
    queryParams.push(content);
    paramCount++;
    // TODO: Regenerate embedding when content changes
    // updateFields.push(`embedding = $${paramCount}`);
    // queryParams.push(await generateEmbedding(content));
    // paramCount++;
  }

  if (content_type !== undefined) {
    updateFields.push(`content_type = $${paramCount}`);
    queryParams.push(content_type);
    paramCount++;
  }

  if (category !== undefined) {
    updateFields.push(`category = $${paramCount}`);
    queryParams.push(category);
    paramCount++;
  }

  if (tags !== undefined) {
    updateFields.push(`tags = $${paramCount}`);
    queryParams.push(tags);
    paramCount++;
  }

  if (source_url !== undefined) {
    updateFields.push(`source_url = $${paramCount}`);
    queryParams.push(source_url);
    paramCount++;
  }

  if (is_active !== undefined) {
    updateFields.push(`is_active = $${paramCount}`);
    queryParams.push(is_active);
    paramCount++;
  }

  if (updateFields.length === 0) {
    throw new AppError('No valid fields to update', 400, 'NO_UPDATE_FIELDS');
  }

  updateFields.push(`last_updated = NOW()`);
  queryParams.push(id);

  const updateQuery = `
    UPDATE knowledge_base 
    SET ${updateFields.join(', ')}
    WHERE id = $${paramCount}
    RETURNING *
  `;

  const result = await query(updateQuery, queryParams);

  if (result.rows.length === 0) {
    throw new AppError('Knowledge entry not found', 404, 'ENTRY_NOT_FOUND');
  }

  logger.info('Knowledge entry updated', {
    entryId: id,
    updatedFields: Object.keys(value)
  });

  res.json({
    success: true,
    data: {
      entry: result.rows[0]
    }
  });
}));

// DELETE /api/knowledge/:id - Delete knowledge entry
router.delete('/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { permanent } = req.query;

  let deleteQuery;
  if (permanent === 'true') {
    deleteQuery = 'DELETE FROM knowledge_base WHERE id = $1 RETURNING id, title';
  } else {
    deleteQuery = `
      UPDATE knowledge_base 
      SET is_active = false, last_updated = NOW()
      WHERE id = $1 AND is_active = true
      RETURNING id, title
    `;
  }

  const result = await query(deleteQuery, [id]);

  if (result.rows.length === 0) {
    throw new AppError('Knowledge entry not found or already inactive', 404, 'ENTRY_NOT_FOUND');
  }

  logger.info('Knowledge entry deleted', {
    entryId: id,
    title: result.rows[0].title,
    permanent: permanent === 'true'
  });

  res.json({
    success: true,
    data: {
      message: permanent === 'true' ? 'Entry permanently deleted' : 'Entry deactivated',
      entry: result.rows[0]
    }
  });
}));

// POST /api/knowledge/bulk-upload - Bulk upload knowledge entries
router.post('/bulk-upload', asyncHandler(async (req, res) => {
  const { entries } = req.body;

  if (!Array.isArray(entries) || entries.length === 0) {
    throw new AppError('Entries array is required', 400, 'INVALID_ENTRIES');
  }

  if (entries.length > 100) {
    throw new AppError('Maximum 100 entries per bulk upload', 400, 'TOO_MANY_ENTRIES');
  }

  const validatedEntries = [];
  const errors = [];

  // Validate each entry
  for (let i = 0; i < entries.length; i++) {
    const { error, value } = createKnowledgeSchema.validate(entries[i]);
    if (error) {
      errors.push({
        index: i,
        error: error.details[0].message
      });
    } else {
      validatedEntries.push({
        ...value,
        id: uuidv4()
      });
    }
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      error: {
        message: 'Validation errors in bulk upload',
        code: 'BULK_VALIDATION_ERROR',
        errors
      }
    });
  }

  try {
    // Insert all entries
    const insertPromises = validatedEntries.map(entry => 
      query(`
        INSERT INTO knowledge_base (
          id, title, content, content_type, category, tags, source_url, last_updated
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
        RETURNING id, title
      `, [entry.id, entry.title, entry.content, entry.content_type, entry.category, entry.tags || [], entry.source_url])
    );

    const results = await Promise.all(insertPromises);

    logger.info('Bulk knowledge upload completed', {
      entriesUploaded: results.length,
      categories: [...new Set(validatedEntries.map(e => e.category).filter(Boolean))]
    });

    res.status(201).json({
      success: true,
      data: {
        message: `Successfully uploaded ${results.length} knowledge entries`,
        entries: results.map(r => r.rows[0]),
        count: results.length
      }
    });

  } catch (uploadError) {
    logger.error('Bulk upload error:', uploadError);
    throw new AppError('Bulk upload failed', 500, 'BULK_UPLOAD_ERROR');
  }
}));

module.exports = router;