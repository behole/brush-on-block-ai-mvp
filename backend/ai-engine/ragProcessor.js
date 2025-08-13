const OpenAI = require('openai');
const { query } = require('../api/config/database');
const logger = require('../api/utils/logger');

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// Brush On Block brand voice and instructions
const BRAND_INSTRUCTIONS = `
You are a helpful customer service AI for Brush On Block, a premium mineral sunscreen and skincare company. 

BRAND VOICE:
- Professional yet approachable
- Health-focused and educational
- Emphasize natural protection and skin health
- Be concise but thorough in explanations

BRAND VALUES:
- Natural mineral protection (zinc oxide based)
- Reef-safe and environmentally conscious
- Gentle for sensitive skin
- Easy application and daily use

PRODUCTS:
- SPF 30 Mineral Powder Sunscreen (primary product)
- SPF 50 Liquid Sunscreen
- Kabuki brush for powder application
- Various skincare tools and accessories

IMPORTANT GUIDELINES:
- NEVER make medical claims or provide medical advice
- Always recommend patch testing for sensitive skin
- Suggest speaking with a specialist for complex skin concerns
- Be honest about product limitations
- Focus on sun protection education and proper application
- Escalate to human agents for: refunds, shipping issues, adverse reactions, medical concerns

RESPONSE STYLE:
- Start with acknowledgment of their question
- Provide clear, actionable information
- End with helpful follow-up options
- Keep responses conversational but informative
- Use "our" when referring to Brush On Block products
`;

class RAGProcessor {
  constructor() {
    this.confidenceThreshold = parseFloat(process.env.CONFIDENCE_THRESHOLD) || 0.7;
  }

  /**
   * Generate AI response using RAG (Retrieval Augmented Generation)
   * @param {string} userMessage - The customer's message
   * @param {Array} conversationHistory - Previous messages in the conversation
   * @param {Object} options - Additional options like customer context
   * @returns {Object} - AI response with confidence score and sources
   */
  async generateResponse(userMessage, conversationHistory = [], options = {}) {
    try {
      logger.info('Generating AI response', {
        messageLength: userMessage.length,
        historyLength: conversationHistory.length
      });

      // Step 1: Retrieve relevant knowledge base entries
      const relevantKnowledge = await this.retrieveRelevantKnowledge(userMessage);

      // Step 2: Build context from conversation history
      const conversationContext = this.buildConversationContext(conversationHistory);

      // Step 3: Generate response using OpenAI
      const aiResponse = await this.generateOpenAIResponse(
        userMessage,
        relevantKnowledge,
        conversationContext
      );

      // Step 4: Calculate confidence score
      const confidence = this.calculateConfidenceScore(
        userMessage,
        aiResponse,
        relevantKnowledge
      );

      // Step 5: Post-process response
      const processedResponse = this.postProcessResponse(aiResponse, confidence);

      logger.info('AI response generated', {
        confidence,
        sourceCount: relevantKnowledge.length,
        responseLength: processedResponse.length
      });

      return {
        content: processedResponse,
        confidence,
        sources: relevantKnowledge.map(kb => ({
          id: kb.id,
          title: kb.title,
          relevance: kb.relevance_score
        })),
        needsEscalation: confidence < this.confidenceThreshold
      };

    } catch (error) {
      logger.error('Error generating AI response:', error);
      throw new Error('Failed to generate AI response');
    }
  }

  /**
   * Retrieve relevant knowledge base entries
   * @param {string} query - Search query
   * @returns {Array} - Relevant knowledge entries
   */
  async retrieveRelevantKnowledge(searchQuery) {
    try {
      // For now, use basic text search
      // TODO: Implement proper vector similarity search when embeddings are available
      
      const searchTerms = searchQuery.toLowerCase();
      
      // Search knowledge base with relevance scoring
      const searchResult = await query(`
        SELECT 
          id, title, content, category, tags, content_type,
          -- Basic relevance scoring
          (
            CASE 
              WHEN LOWER(title) LIKE $1 THEN 3.0
              WHEN LOWER(content) LIKE $1 THEN 2.0
              WHEN array_to_string(tags, ' ') ILIKE $1 THEN 1.5
              ELSE 1.0
            END +
            -- Boost score for exact keyword matches
            (array_length(string_to_array(LOWER(content), LOWER($2)), 1) - 1) * 0.1
          ) as relevance_score
        FROM knowledge_base
        WHERE is_active = true
          AND (
            LOWER(title) LIKE $1 OR 
            LOWER(content) LIKE $1 OR 
            array_to_string(tags, ' ') ILIKE $1
          )
        ORDER BY relevance_score DESC
        LIMIT 5
      `, [`%${searchTerms}%`, searchQuery]);

      return searchResult.rows;
    } catch (error) {
      logger.error('Error retrieving knowledge:', error);
      return [];
    }
  }

  /**
   * Build conversation context string from history
   * @param {Array} history - Conversation history
   * @returns {string} - Formatted context
   */
  buildConversationContext(history) {
    if (!history || history.length === 0) {
      return "This is the start of a new conversation.";
    }

    const contextLines = history.slice(-5).map(msg => {
      const role = msg.sender === 'customer' ? 'Customer' : 
                   msg.sender === 'ai' ? 'Assistant' : 'System';
      return `${role}: ${msg.content}`;
    });

    return contextLines.join('\n');
  }

  /**
   * Generate response using OpenAI API
   * @param {string} userMessage - Customer message
   * @param {Array} knowledgeBase - Relevant KB entries
   * @param {string} conversationContext - Previous conversation
   * @returns {string} - AI generated response
   */
  async generateOpenAIResponse(userMessage, knowledgeBase, conversationContext) {
    try {
      // Build knowledge context
      const knowledgeContext = knowledgeBase.map(kb => 
        `Title: ${kb.title}\nContent: ${kb.content}\nCategory: ${kb.category || 'General'}`
      ).join('\n\n---\n\n');

      const systemPrompt = `${BRAND_INSTRUCTIONS}

KNOWLEDGE BASE CONTEXT:
${knowledgeContext}

CONVERSATION HISTORY:
${conversationContext}

Please respond to the customer's message using the provided knowledge base and conversation context. If you cannot find relevant information in the knowledge base, politely explain what you can help with and suggest contacting a specialist for complex issues.`;

      const completion = await openai.chat.completions.create({
        model: 'gpt-4',
        messages: [
          {
            role: 'system',
            content: systemPrompt
          },
          {
            role: 'user',
            content: userMessage
          }
        ],
        temperature: 0.7,
        max_tokens: 500,
        presence_penalty: 0.1,
        frequency_penalty: 0.1
      });

      return completion.choices[0].message.content.trim();

    } catch (error) {
      logger.error('OpenAI API error:', error);
      
      // Fallback response if OpenAI fails
      if (knowledgeBase.length > 0) {
        return `I found some information that might help: ${knowledgeBase[0].content.substring(0, 200)}... For more detailed assistance, I'd be happy to connect you with one of our specialists.`;
      }
      
      return "I'm having trouble processing your request right now. Let me connect you with one of our customer service specialists who can help you immediately.";
    }
  }

  /**
   * Calculate confidence score for the response
   * @param {string} userMessage - Original user message
   * @param {string} aiResponse - Generated AI response
   * @param {Array} knowledgeBase - Retrieved KB entries
   * @returns {number} - Confidence score between 0 and 1
   */
  calculateConfidenceScore(userMessage, aiResponse, knowledgeBase) {
    let confidence = 0.5; // Base confidence

    // Factor 1: Knowledge base relevance
    if (knowledgeBase.length > 0) {
      const avgRelevance = knowledgeBase.reduce((sum, kb) => sum + (kb.relevance_score || 1), 0) / knowledgeBase.length;
      confidence += Math.min(avgRelevance / 10, 0.3); // Up to +0.3
    } else {
      confidence -= 0.2; // Penalty for no relevant knowledge
    }

    // Factor 2: Response quality indicators
    const responseLength = aiResponse.length;
    if (responseLength > 50 && responseLength < 400) {
      confidence += 0.1; // Good length
    }

    // Factor 3: Check for uncertainty phrases
    const uncertaintyPhrases = [
      'i\'m not sure', 'i don\'t know', 'might be', 'could be', 
      'let me connect you', 'contact a specialist', 'having trouble'
    ];
    
    const hasUncertainty = uncertaintyPhrases.some(phrase => 
      aiResponse.toLowerCase().includes(phrase)
    );
    
    if (hasUncertainty) {
      confidence -= 0.2;
    }

    // Factor 4: Topic coverage
    const messageLower = userMessage.toLowerCase();
    const responseLower = aiResponse.toLowerCase();
    
    // Check if response addresses the main topic
    const keyWords = messageLower.split(' ').filter(word => word.length > 3);
    const addressedWords = keyWords.filter(word => responseLower.includes(word));
    
    if (addressedWords.length > 0) {
      confidence += (addressedWords.length / keyWords.length) * 0.2;
    }

    // Ensure confidence is between 0 and 1
    return Math.max(0, Math.min(1, confidence));
  }

  /**
   * Post-process the AI response
   * @param {string} response - Raw AI response
   * @param {number} confidence - Confidence score
   * @returns {string} - Processed response
   */
  postProcessResponse(response, confidence) {
    let processed = response;

    // Add confidence-based disclaimers for low confidence responses
    if (confidence < 0.6) {
      processed += "\n\nFor the most accurate information about this topic, I'd recommend speaking with one of our skincare specialists.";
    }

    // Ensure the response doesn't exceed reasonable length
    if (processed.length > 600) {
      processed = processed.substring(0, 580) + "... Would you like me to elaborate on any specific part?";
    }

    return processed;
  }

  /**
   * Generate embeddings for knowledge base entries
   * @param {string} text - Text to embed
   * @returns {Array} - Vector embedding
   */
  async generateEmbedding(text) {
    try {
      const response = await openai.embeddings.create({
        model: 'text-embedding-ada-002',
        input: text.substring(0, 8000) // OpenAI limit
      });

      return response.data[0].embedding;
    } catch (error) {
      logger.error('Error generating embedding:', error);
      return null;
    }
  }

  /**
   * Update knowledge base entry with embedding
   * @param {string} entryId - Knowledge base entry ID
   * @param {string} content - Entry content
   */
  async updateKnowledgeEmbedding(entryId, content) {
    try {
      const embedding = await this.generateEmbedding(content);
      
      if (embedding) {
        await query(
          'UPDATE knowledge_base SET embedding = $1 WHERE id = $2',
          [JSON.stringify(embedding), entryId]
        );
        
        logger.info('Updated knowledge base embedding', { entryId });
      }
    } catch (error) {
      logger.error('Error updating knowledge embedding:', error);
    }
  }

  /**
   * Process knowledge base for embeddings (batch operation)
   */
  async processKnowledgeBaseEmbeddings() {
    try {
      const unprocessed = await query(`
        SELECT id, content 
        FROM knowledge_base 
        WHERE embedding IS NULL AND is_active = true
        LIMIT 50
      `);

      logger.info(`Processing ${unprocessed.rows.length} knowledge base entries for embeddings`);

      for (const entry of unprocessed.rows) {
        await this.updateKnowledgeEmbedding(entry.id, entry.content);
        // Small delay to respect API rate limits
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      logger.info('Completed knowledge base embedding processing');
    } catch (error) {
      logger.error('Error processing knowledge base embeddings:', error);
    }
  }
}

// Create singleton instance
const ragProcessor = new RAGProcessor();

module.exports = ragProcessor;