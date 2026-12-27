"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.QUESTIONS = exports.QUESTION_SECTIONS = exports.AGENTS = exports.PLAN_NAMES = void 0;
exports.PLAN_NAMES = ['BASIC', 'ADVANCED', 'ENTERPRISE'];
exports.AGENTS = [
    { key: 'BRAND_INTEGRATOR_BRAIN', name: 'Brand Integrator Brain' },
    { key: 'STORY_TELLER', name: 'Story Teller' },
    { key: 'IMAGE_GENERATOR', name: 'Image Generator' },
    { key: 'VIDEO_GENERATOR', name: 'Video Generator' },
    { key: 'CAMPAIGN_MAKER', name: 'Campaign Maker' },
    { key: 'BRAND_DIGITAL_ACTIVATION', name: 'Brand Digital Activation' },
    { key: 'CAMPAIGN_STUDIO', name: 'Campaign Studio' },
    { key: 'AVATAR', name: 'Brand Promoter' },
    { key: 'DETAIL_DESIGN', name: 'Detail Design' },
    { key: 'SECURE_CHAT', name: 'Secure chat' },
    { key: 'BEXLOGIX', name: 'BexLogix' },
];
exports.QUESTION_SECTIONS = [
    { key: 'COMPANY', title: 'Company', orderIndex: 1 },
    { key: 'CONSUMER_MARKET_SEGMENTATION', title: 'Consumer / Market Segmentation', orderIndex: 2 },
    { key: 'USER_PERSONA', title: 'User Persona', orderIndex: 3 },
    { key: 'PRODUCTS_SERVICES', title: 'Products / Services', orderIndex: 4 },
    { key: 'CONTEXT', title: 'Context', orderIndex: 5 },
    { key: 'STYLE_TONE_OF_VOICE', title: 'Style / Tone of Voice', orderIndex: 6 },
];
exports.QUESTIONS = [
    {
        "sectionKey": "CONSUMER_MARKET_SEGMENTATION",
        "key": "DEFINITION_OF_PRIMARY_MAIN_AND_SECONDARY_TARGET_AUDIENCES",
        "questionText": "Definition of primary, main, and secondary target audiences",
        "helpText": "Define your primary, main, and secondary target audience groups, explaining their differences and priorities.",
        "inputType": "textarea",
        "orderIndex": 1
    },
    {
        "sectionKey": "CONSUMER_MARKET_SEGMENTATION",
        "key": "TARGET_AUDIENCE_DEMOGRAPHICS_DEFINITION",
        "questionText": "Target Audience Demographics Definition",
        "helpText": "Provide demographic details (age, gender, location, income, etc.) about your target audience.",
        "inputType": "textarea",
        "orderIndex": 2
    },
    {
        "sectionKey": "CONSUMER_MARKET_SEGMENTATION",
        "key": "TARGET_AUDIENCE_PSYCHOGRAPHICS_DEFINITION",
        "questionText": "Target Audience Psychographics Definition",
        "helpText": "Identify the psychographic traits of your target audience—lifestyle, interests, attitudes, and values.",
        "inputType": "textarea",
        "orderIndex": 3
    },
    {
        "sectionKey": "CONSUMER_MARKET_SEGMENTATION",
        "key": "TARGET_AUDIENCE_ECONOMIC_CHARACTERISTICS",
        "questionText": "Target Audience Economic Characteristics",
        "helpText": "Describe the economic characteristics of your target audience, such as income level, purchasing power, and spending habits.",
        "inputType": "textarea",
        "orderIndex": 4
    },
    {
        "sectionKey": "CONSUMER_MARKET_SEGMENTATION",
        "key": "TARGET_AUDIENCE_SOCIOGRAPHIC",
        "questionText": "Target Audience Sociographic",
        "helpText": "Provide sociographic insights, including social status, group affiliations, and cultural influences of your target audience.",
        "inputType": "textarea",
        "orderIndex": 5
    },
    {
        "sectionKey": "USER_PERSONA",
        "key": "TARGET_PERSONAS",
        "questionText": "Target Personas",
        "helpText": "Create detailed profiles of your target personas, including demographic, psychographic, and behavioral information.",
        "inputType": "textarea",
        "orderIndex": 1
    },
    {
        "sectionKey": "USER_PERSONA",
        "key": "TARGET_PERSONAS_AND_LIFESTYLE",
        "questionText": "Target Personas and Lifestyle",
        "helpText": "Describe the lifestyles of your target personas, including daily routines, hobbies, and leisure activities.",
        "inputType": "textarea",
        "orderIndex": 2
    },
    {
        "sectionKey": "USER_PERSONA",
        "key": "THE_PAINS_OF_TARGET_PERSONAS",
        "questionText": "The Pains of Target Personas",
        "helpText": "Identify the fears, concerns, or pain points that your target personas want to avoid or overcome.",
        "inputType": "textarea",
        "orderIndex": 3
    },
    {
        "sectionKey": "USER_PERSONA",
        "key": "THE_VALUES_OF_TARGET_PERSONAS",
        "questionText": "The Values of Target Personas",
        "helpText": "Outline the core values that your target personas hold, which influence their purchasing decisions.",
        "inputType": "textarea",
        "orderIndex": 4
    },
    {
        "sectionKey": "USER_PERSONA",
        "key": "THE_ASPIRATIONS_OF_TARGET_PERSONAS",
        "questionText": "The Aspirations of Target Personas",
        "helpText": "Describe the aspirations, dreams, and goals of your target personas to understand what motivates them.",
        "inputType": "textarea",
        "orderIndex": 5
    },
    {
        "sectionKey": "USER_PERSONA",
        "key": "TARGET_PERSONA_S_HOBBIES",
        "questionText": "Target Persona's Hobbies",
        "helpText": "List common hobbies and interests of your target personas that may influence their purchasing decisions.",
        "inputType": "textarea",
        "orderIndex": 6
    },
    {
        "sectionKey": "USER_PERSONA",
        "key": "TARGET_PERSONA_S_PERSONALITY_TEMPERAMENT",
        "questionText": "Target Persona's Personality & Temperament",
        "helpText": "Describe the personality traits and temperament of your target personas (e.g., extroverted, analytical, adventurous).",
        "inputType": "textarea",
        "orderIndex": 7
    },
    {
        "sectionKey": "COMPANY",
        "key": "COMPANY_OVERVIEW_INTRODUCTION",
        "questionText": "Company Overview / Introduction",
        "helpText": "Write a brief introduction to your brand, including its name, industry, founding date, and a summary of what it offers.",
        "inputType": "textarea",
        "orderIndex": 1
    },
    {
        "sectionKey": "COMPANY",
        "key": "BRAND_ESSENCE_CORE_VALUES",
        "questionText": "Brand Essence / Core Values",
        "helpText": "Define the fundamental idea or emotional core that represents your brand’s identity and purpose. Summarize the timeless value and personality that remain consistent across all products and communications.",
        "inputType": "textarea",
        "orderIndex": 2
    },
    {
        "sectionKey": "COMPANY",
        "key": "COMPANY_BACKGROUND",
        "questionText": "Company Background",
        "helpText": "Provide an overview of your company’s history, including founding story, key milestones, and evolution over time.",
        "inputType": "textarea",
        "orderIndex": 3
    },
    {
        "sectionKey": "COMPANY",
        "key": "PRESENT_NARRATIVE",
        "questionText": "Present Narrative",
        "helpText": "Describe your brand’s current story—how it is perceived today, what stage it is in, and how customers relate to it at this moment.",
        "inputType": "textarea",
        "orderIndex": 4
    },
    {
        "sectionKey": "COMPANY",
        "key": "FUTURE_NARRATIVE",
        "questionText": "Future Narrative",
        "helpText": "Illustrate the envisioned story of your brand’s future—where it aims to go, how it will evolve, and what long-term impact it seeks to create.",
        "inputType": "textarea",
        "orderIndex": 5
    },
    {
        "sectionKey": "COMPANY",
        "key": "BRAND_ARCHETYPE",
        "questionText": "Brand Archetype",
        "helpText": "Identify the archetype that best represents your brand (e.g., hero, caregiver, explorer) and explain why this archetype aligns with your brand’s personality.",
        "inputType": "textarea",
        "orderIndex": 6
    },
    {
        "sectionKey": "COMPANY",
        "key": "BRAND_ARCHITECTURE",
        "questionText": "Brand Architecture",
        "helpText": "Describe how your various sub-brands or product lines are organized under the overarching brand (e.g., branded house vs. house of brands).",
        "inputType": "textarea",
        "orderIndex": 7
    },
    {
        "sectionKey": "COMPANY",
        "key": "BRAND_POSITIONING",
        "questionText": "Brand Positioning",
        "helpText": "Explain how your brand is positioned in the market relative to competitors, including target segment, unique benefits, and perceived value.",
        "inputType": "textarea",
        "orderIndex": 8
    },
    {
        "sectionKey": "COMPANY",
        "key": "BRAND_PURPOSE",
        "questionText": "Brand Purpose",
        "helpText": "Define the underlying reason your brand exists beyond making profit, such as the social or emotional impact it aims to have.",
        "inputType": "textarea",
        "orderIndex": 9
    },
    {
        "sectionKey": "COMPANY",
        "key": "BRAND_VISION",
        "questionText": "Brand Vision",
        "helpText": "Express the vision statement for brand, describing the ideal future state the company aims to achieve.",
        "inputType": "textarea",
        "orderIndex": 10
    },
    {
        "sectionKey": "COMPANY",
        "key": "BRAND_MISSION",
        "questionText": "Brand Mission",
        "helpText": "State the specific mission statement for brand—its purpose and objectives within the broader business context.",
        "inputType": "textarea",
        "orderIndex": 11
    },
    {
        "sectionKey": "COMPANY",
        "key": "BRAND_SLOGAN",
        "questionText": "Brand Slogan",
        "helpText": "Write a concise and memorable slogan that captures the brand’s promise, emotional impact, or key differentiator in a few powerful words.",
        "inputType": "textarea",
        "orderIndex": 12
    },
    {
        "sectionKey": "COMPANY",
        "key": "BRAND_STRATEGIC_RECOURSES",
        "questionText": "Brand Strategic Recourses",
        "helpText": "Identify key resources (e.g., human, financial, technological) that your brand relies on to execute its strategy.",
        "inputType": "textarea",
        "orderIndex": 13
    },
    {
        "sectionKey": "COMPANY",
        "key": "KEY_SUCCESS_FACTORS",
        "questionText": "Key Success Factors",
        "helpText": "Identify the critical factors that determine success for your brand or business (e.g., product quality, customer satisfaction, innovation).",
        "inputType": "textarea",
        "orderIndex": 14
    },
    {
        "sectionKey": "COMPANY",
        "key": "CURRENT_REVENUE_MODEL",
        "questionText": "Current Revenue Model",
        "helpText": "Describe the current revenue streams of your brand—how it generates income through sales, subscriptions, services, or partnerships.",
        "inputType": "textarea",
        "orderIndex": 15
    },
    {
        "sectionKey": "COMPANY",
        "key": "STRATEGIC_PARTNERS",
        "questionText": "Strategic Partners",
        "helpText": "Identify important external partners, organizations, or suppliers that support your brand’s growth, distribution, or innovation strategy.",
        "inputType": "textarea",
        "orderIndex": 16
    },
    {
        "sectionKey": "PRODUCTS_SERVICES",
        "key": "PRODUCT_SERVICE_GROUPS",
        "questionText": "Product / Service Groups",
        "helpText": "Categorize the products into groups or lines and provide a brief description of each group.",
        "inputType": "textarea",
        "orderIndex": 1
    },
    {
        "sectionKey": "PRODUCTS_SERVICES",
        "key": "PRODUCT_SERVICES_PRICE_POSITIONING",
        "questionText": "Product / Services Price Positioning",
        "helpText": "Explain how products are positioned in the market relative to competitors, including target audience and distinguishing attributes.",
        "inputType": "textarea",
        "orderIndex": 2
    },
    {
        "sectionKey": "PRODUCTS_SERVICES",
        "key": "PRODUCT_SERVICES_FEATURES",
        "questionText": "Product / Services Features",
        "helpText": "Describe the key features of each product that customers should know.",
        "inputType": "textarea",
        "orderIndex": 3
    },
    {
        "sectionKey": "PRODUCTS_SERVICES",
        "key": "PRODUCT_SERVICES_SOLUTION_OFFERING_PAIN_RELATED",
        "questionText": "Product / Services Solution Offering (Pain Related)",
        "helpText": "Explain how your product or service directly solves customer pain points—what problems it removes, eases, or transforms into positive experiences.",
        "inputType": "textarea",
        "orderIndex": 4
    },
    {
        "sectionKey": "PRODUCTS_SERVICES",
        "key": "PRODUCT_SERVICES_S_COMPETITIVE_ADVANTAGE",
        "questionText": "Product / Services 's Competitive Advantage",
        "helpText": "Explain the competitive advantages of products—what makes them better or different from competitors.",
        "inputType": "textarea",
        "orderIndex": 5
    },
    {
        "sectionKey": "PRODUCTS_SERVICES",
        "key": "PRODUCT_SERVICES_BENEFITS_EMOTIONAL_FUNCTIONAL",
        "questionText": "Product / Services Benefits (Emotional & Functional)",
        "helpText": "List both emotional and functional benefits that products provide to customers.",
        "inputType": "textarea",
        "orderIndex": 6
    },
    {
        "sectionKey": "PRODUCTS_SERVICES",
        "key": "PRODUCT_SERVICES_SWOT",
        "questionText": "Product / Services SWOT",
        "helpText": "Conduct a SWOT analysis for products—list strengths, weaknesses, opportunities, and threats.",
        "inputType": "textarea",
        "orderIndex": 7
    },
    {
        "sectionKey": "PRODUCTS_SERVICES",
        "key": "PRODUCT_SERVICES_POD",
        "questionText": "Product / Services POD",
        "helpText": "Identify the Points of Difference (POD) that set products apart from others in the market.",
        "inputType": "textarea",
        "orderIndex": 8
    },
    {
        "sectionKey": "PRODUCTS_SERVICES",
        "key": "PRODUCT_SERVICES_POP",
        "questionText": "Product / Services POP",
        "helpText": "Clarify the Points of Parity (POP) for products—attributes or benefits that are essential to meet industry standards or customer expectations.",
        "inputType": "textarea",
        "orderIndex": 9
    },
    {
        "sectionKey": "PRODUCTS_SERVICES",
        "key": "PRODUCT_SERVICE_DEVELOPMENT_STRATEGY_ROADMAP",
        "questionText": "Product / Service Development Strategy / Roadmap",
        "helpText": "Outline the development plan or roadmap for your products or services, including stages of innovation, testing, and market release.",
        "inputType": "textarea",
        "orderIndex": 10
    },
    {
        "sectionKey": "PRODUCTS_SERVICES",
        "key": "MARKETING_PLANS_AND_STRATEGY",
        "questionText": "Marketing Plans and Strategy",
        "helpText": "Outline your overall marketing plan and strategy—objectives, tactics, channels, budget, and measurement of success.",
        "inputType": "textarea",
        "orderIndex": 11
    },
    {
        "sectionKey": "PRODUCTS_SERVICES",
        "key": "SALES_STRATEGY",
        "questionText": "Sales Strategy",
        "helpText": "Provide details on your sales strategy—how you plan to convert leads into customers, pricing models, and sales team structure.",
        "inputType": "textarea",
        "orderIndex": 12
    },
    {
        "sectionKey": "CONTEXT",
        "key": "MARKET_OVERVIEW",
        "questionText": "Market Overview",
        "helpText": "Provide an overview of the market in which operates—size, growth rate, segmentation, and key opportunities.",
        "inputType": "textarea",
        "orderIndex": 1
    },
    {
        "sectionKey": "CONTEXT",
        "key": "MARKET_SIZE",
        "questionText": "Market Size",
        "helpText": "Estimate and describe the total market size for your brand, including potential customer base, sales volume, and revenue opportunity.",
        "inputType": "textarea",
        "orderIndex": 2
    },
    {
        "sectionKey": "CONTEXT",
        "key": "INDUSTRY_MARKET_TRENDS",
        "questionText": "Industry Market Trends",
        "helpText": "Summarize broader trends within your industry, such as technological advancements, regulatory changes, or shifts in customer expectations.",
        "inputType": "textarea",
        "orderIndex": 3
    },
    {
        "sectionKey": "CONTEXT",
        "key": "EVOLVING_MARKET_TRENDS",
        "questionText": "Evolving Market Trends",
        "helpText": "Describe current and emerging market trends relevant to your industry and how they might impact your brand.",
        "inputType": "textarea",
        "orderIndex": 4
    },
    {
        "sectionKey": "CONTEXT",
        "key": "COMPETITORS_MARKET_PLAYERS_MARKET_SHARE_DETAILS",
        "questionText": "Competitors & Market Players (Market Share Details)",
        "helpText": "List your main competitors and other significant market players, including their approximate market share and strengths.",
        "inputType": "textarea",
        "orderIndex": 5
    },
    {
        "sectionKey": "CONTEXT",
        "key": "ALTERNATIVE_SOLOUTIONS_ALTERNATE_COMPETITORS",
        "questionText": "alternative soloutions / alternate competitors",
        "helpText": "List alternate competitors and solutions that your user may choose them over you. These competors arent in the same sector or industy as you are.",
        "inputType": "textarea",
        "orderIndex": 6
    },
    {
        "sectionKey": "CONTEXT",
        "key": "UNIQUE_FEATURES_OF_THREE_MAIN_COMPETITORS",
        "questionText": "Unique Features of Three Main Competitors",
        "helpText": "Identify and describe unique features or strengths of three main competitors that differentiate them in the market.",
        "inputType": "textarea",
        "orderIndex": 7
    },
    {
        "sectionKey": "CONTEXT",
        "key": "COMPETITORS_MARKETING_STRATEGY",
        "questionText": "Competitors Marketing Strategy",
        "helpText": "Summarize how your main competitors approach marketing—key messages, channels used, and positioning techniques they employ.",
        "inputType": "textarea",
        "orderIndex": 8
    },
    {
        "sectionKey": "CONTEXT",
        "key": "COMPETITORS_SALES_STRATEGY",
        "questionText": "Competitors Sales Strategy",
        "helpText": "Describe the sales methods and distribution approaches competitors use, including pricing models, partnerships, and customer acquisition tactics.",
        "inputType": "textarea",
        "orderIndex": 9
    },
    {
        "sectionKey": "CONTEXT",
        "key": "EVENTS_AND_SEASONS_IMPACTING_DEMAND_AND_CONSUMER_BEHAVIOR",
        "questionText": "Events and Seasons Impacting Demand and Consumer Behavior",
        "helpText": "Identify events, holidays, or seasonal patterns that influence demand for your products or services and how consumer behavior changes.",
        "inputType": "textarea",
        "orderIndex": 10
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "STYLE_PILLARS",
        "questionText": "Style Pillars",
        "helpText": "Define the six style pillars that guide the design and presentation of products (e.g., minimalism, elegance, innovation).",
        "inputType": "textarea",
        "orderIndex": 1
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "DESIGN_PHILOSOPHY",
        "questionText": "Design Philosophy",
        "helpText": "Explain the guiding principles behind your design approach—how functionality, aesthetics, and emotion combine to express your brand’s values.",
        "inputType": "textarea",
        "orderIndex": 2
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "DESIGN_PERSONALITY",
        "questionText": "Design Personality",
        "helpText": "Describe the personality traits and persona of products and design as if they were characters (e.g., bold, sophisticated, friendly).",
        "inputType": "textarea",
        "orderIndex": 3
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "BRAND_MAIN_COLORS_HEX_CODE",
        "questionText": "Brand Main Colors (Hex Code)",
        "helpText": "Define the primary and secondary brand colors with their exact HEX codes. Explain the role of each color in representing the brand’s mood, hierarchy, and visual consistency across digital and physical materials.",
        "inputType": "textarea",
        "orderIndex": 4
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "VISUAL_IDENTITY_CORE",
        "questionText": "Visual Identity Core",
        "helpText": "Describe the core visual identity elements for products, such as logo usage, color palette, typography, and imagery.",
        "inputType": "textarea",
        "orderIndex": 5
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "PRODUCT_DESIGN_CONSIDERATION",
        "questionText": "Product Design consideration",
        "helpText": "Describe the overall design philosophy for products, including functional and aesthetic considerations.",
        "inputType": "textarea",
        "orderIndex": 6
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "PACKAGING_DESIGN_CONSIDERATION",
        "questionText": "Packaging Design consideration",
        "helpText": "Describe preferred packaging designs for products, including materials, formats, and design themes.",
        "inputType": "textarea",
        "orderIndex": 7
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "FASHION_DESIGN_CONSIDERATION",
        "questionText": "Fashion Design consideration",
        "helpText": "Describe the fashion design elements and aesthetics for products (colors, patterns, materials, style influences).",
        "inputType": "textarea",
        "orderIndex": 8
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "GRAPHIC_PRINT_DESIGN_CONSIDERATION",
        "questionText": "Graphic / Print Design consideration",
        "helpText": "Describe the design guidelines for print and graphic materials (brochures, flyers) used for products.",
        "inputType": "textarea",
        "orderIndex": 9
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "SPACE_DESIGN_CONSIDERATION",
        "questionText": "Space Design consideration",
        "helpText": "Describe how physical spaces (e.g., retail stores, trade booths) should be designed to reflect the brand.",
        "inputType": "textarea",
        "orderIndex": 10
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "PROMOTIONAL_ITEMS_AND_MERCHANDIZES_CONSIDERATION",
        "questionText": "Promotional Items and Merchandizes consideration",
        "helpText": "Describe preferred merchandizes and promotional items for products, including materials, formats, and design themes.",
        "inputType": "textarea",
        "orderIndex": 11
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "NON_NEGOTIABLE_STYLE_RULES_FOR_DESIGN",
        "questionText": "Non-Negotiable Style Rules for Design",
        "helpText": "Specify brand rules for products that are absolute and cannot be compromised (e.g., never use certain colors).",
        "inputType": "textarea",
        "orderIndex": 12
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "DEFINING_TONE_OF_VOICE",
        "questionText": "Defining Tone of Voice",
        "helpText": "Describe the overall tone of voice across communications—formal, casual, playful, authoritative, etc.",
        "inputType": "textarea",
        "orderIndex": 13
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "DEFINING_THE_BRAND_LANGUEAGE",
        "questionText": "Defining the Brand Langueage",
        "helpText": "Define the tone of voice that represents your brand, including key attributes and guidelines for consistency.",
        "inputType": "textarea",
        "orderIndex": 14
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "TONE_OF_VOICE_STYLE_STACK",
        "questionText": "Tone of Voice Style Stack",
        "helpText": "Outline a hierarchical stack of tone styles that guide how the brand communicates across different contexts.",
        "inputType": "textarea",
        "orderIndex": 15
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "GUIDELINES_FOR_PRODUCT_TONE_OF_VOICE_DOS_AND_DON_TS",
        "questionText": "Guidelines for Product Tone of Voice (Dos and Don’ts)",
        "helpText": "Provide specific guidelines for the tone of voice used for products—behaviors to follow and avoid.",
        "inputType": "textarea",
        "orderIndex": 16
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "SOCIAL_MEDIA_TONE_OF_VOICE_EXAMPLES",
        "questionText": "Social Media Tone of Voice Examples",
        "helpText": "Present examples of the tone of voice used on social media platforms, showing how the brand engages with audiences.",
        "inputType": "textarea",
        "orderIndex": 17
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "BLOG_POST_TONE_OF_VOICE_EXAMPLES",
        "questionText": "Blog Post Tone of Voice Examples",
        "helpText": "Provide examples of tone and style used in your blog posts to convey your brand’s personality.",
        "inputType": "textarea",
        "orderIndex": 18
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "PRODUCT_ADVERTORIAL_TONE_EXAMPLES",
        "questionText": "Product Advertorial Tone Examples",
        "helpText": "Provide examples of tone and style for advertorial content promoting products.",
        "inputType": "textarea",
        "orderIndex": 19
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "TONE_OF_VOICE_EXAMPLES_IN_PACKAGING",
        "questionText": "Tone of Voice Examples in Packaging",
        "helpText": "Provide examples of language and tone used on product packaging to communicate brand personality.",
        "inputType": "textarea",
        "orderIndex": 20
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "POINT_OF_SALE_TONE_EXAMPLES",
        "questionText": "Point of Sale Tone Examples",
        "helpText": "Provide examples of tone and messaging used at the point of sale to engage customers.",
        "inputType": "textarea",
        "orderIndex": 21
    },
    {
        "sectionKey": "STYLE_TONE_OF_VOICE",
        "key": "SHORT_COPYWRITING_TONE_EXAMPLES",
        "questionText": "Short Copywriting Tone Examples",
        "helpText": "Provide examples of tone and style for short copy (e.g., taglines, slogans) used to describe products.",
        "inputType": "textarea",
        "orderIndex": 22
    }
];
//# sourceMappingURL=catalog.js.map