
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { IeltsPart, GeneratedResponse, QuestionData, WordTranslation, Topic, TopicCategory, PracticeFeedback, MockExamTurn, OverallFeedback } from "../types";

const getClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) throw new Error("API_KEY is missing from environment variables");
  return new GoogleGenAI({ apiKey });
};

export const categorizeTopic = async (userInput: string, existingCategories: string[]): Promise<Topic> => {
  const ai = getClient();
  
  const categoriesStr = existingCategories.join("', '");

  const prompt = `
    Analyze the user's requested IELTS Speaking topic: "${userInput}".
    
    Context:
    The current available categories are: ['${categoriesStr}'].

    Task:
    1. Standardize the name (e.g. "robots" -> "Robotics", "my house" -> "Accommodation").
    2. Select the BEST fitting category from the provided list.
    3. IF AND ONLY IF the topic fits absolutely NONE of the existing categories, create a NEW, concise category name (e.g., "Medical", "Politics", "Finance"). It should be 1-2 words max.
    4. Select a single relevant emoji icon.
    
    Return JSON format.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
            name: { type: Type.STRING },
            icon: { type: Type.STRING },
            category: { type: Type.STRING, description: "Existing category or a new one if absolutely necessary" }
        },
        required: ["name", "icon", "category"]
      }
    }
  });

  const data = JSON.parse(response.text || '{}');
  
  return {
    id: `custom-${Date.now()}`,
    name: data.name || userInput,
    icon: data.icon || '✨',
    category: data.category || 'General',
    isCustom: true
  };
};

export const generateQuestionsForTopic = async (
  topicName: string,
  part: IeltsPart
): Promise<QuestionData[]> => {
  const ai = getClient();
  
  // Different prompt strategy based on Part
  let prompt = "";
  if (part === IeltsPart.Part1) {
    prompt = `Generate 8 distinct IELTS Speaking Part 1 questions related to the topic: "${topicName}". 
    The questions should range from simple preference questions to slightly more descriptive ones. 
    Provide a Simplified Chinese translation for each question.
    Return only the questions list.`;
  } else {
    prompt = `Generate 1 IELTS Speaking Part 2 Cue Card topic related to "${topicName}" AND 4 follow-up Part 3 questions related to that cue card.
    Provide a Simplified Chinese translation for the Cue Card topic and each Part 3 question.
    
    Output format for text (English):
    1. [Cue Card Title]: Describe a... You should say: ...
    2. [Part 3 Question]...`;
  }

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                text: { type: Type.STRING },
                translation: { type: Type.STRING, description: "Chinese translation of the question" },
                subType: { type: Type.STRING, enum: ["Normal", "Cue Card", "Follow Up"] }
              },
              required: ["text", "translation", "subType"]
            }
          }
        }
      }
    }
  });

  const data = JSON.parse(response.text || '{"questions": []}');
  
  return data.questions.map((q: any, index: number) => ({
    id: `${Date.now()}-${index}`,
    text: q.text,
    translation: q.translation,
    part: part,
    subPart: q.subType === "Cue Card" ? "Cue Card" : "Follow Up"
  }));
};

export const generateIeltsAnswer = async (
  question: string,
  part: IeltsPart,
  subPart?: string
): Promise<GeneratedResponse> => {
  const ai = getClient();

  const isCueCard = subPart === 'Cue Card';
  
  // Optimized for Latency: Reduced from 5 versions to 3, and strictly limits on highlights.
  const systemInstruction = `You are an expert IELTS Examiner.
  Generate natural, spoken-style answers appropriate for candidates.

  You MUST generate EXACTLY THREE (3) distinct versions of the answer:
  1. **Band 7.0**: Clear, accurate, good vocabulary, well-organized.
  2. **Band 8.0**: Sophisticated, native-like phrasing, complex structures used naturally.
  3. **Band 9.0 (Expert)**: Flawless, nuanced, highly sophisticated vocabulary, near-native fluency and coherence.

  Formatting Rules:
  - Avoid overly formal written connectors (e.g., "Furthermore", "Moreover") in Part 1. 
  - Use contractions (e.g., "I'd", "it's") and phrasal verbs.
  - For Part 1: 2-4 sentences.
  - For Part 2: ~160 words (monologue).
  - For Part 3: 4-6 sentences (analytical).

  For EACH of the 3 answer versions, extract specific learning points (Strict Limits for Speed):
  - 'vocabHighlights': MAX 2 key words with IPA and Part of Speech.
  - 'phraseHighlights': MAX 2 collocations/idioms.
  - 'patternHighlights': MAX 1 useful sentence structure/grammar point.
  
  CRITICAL: Every learning point MUST include:
  - 'example': A short sentence using the word/phrase/pattern (different from the model answer).
  - 'exampleTranslation': The Chinese translation of that example sentence.

  Shared Content:
  - 'examinerTip': A single section in Simplified Chinese that explains the "Answer Strategy" (回答思路) applicable to this question type.`;

  const prompt = `Question: "${question}"
  Part: ${part} ${isCueCard ? '(Cue Card Monologue)' : ''}
  
  Generate JSON response with exactly 3 sample answers (Band 7.0, Band 8.0, Band 9.0).`;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
    config: {
      systemInstruction: systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          sampleAnswers: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING, description: "e.g., 'Band 7.0', 'Band 9.0'" },
                english: { type: Type.STRING },
                chinese: { type: Type.STRING },
                vocabHighlights: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      text: { type: Type.STRING },
                      subText: { type: Type.STRING, description: "IPA and POS" },
                      definition: { type: Type.STRING },
                      translation: { type: Type.STRING },
                      example: { type: Type.STRING },
                      exampleTranslation: { type: Type.STRING }
                    },
                    required: ["text", "subText", "definition", "translation", "example", "exampleTranslation"]
                  }
                },
                phraseHighlights: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      text: { type: Type.STRING },
                      definition: { type: Type.STRING },
                      translation: { type: Type.STRING },
                      example: { type: Type.STRING },
                      exampleTranslation: { type: Type.STRING }
                    },
                    required: ["text", "definition", "translation", "example", "exampleTranslation"]
                  }
                },
                patternHighlights: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      text: { type: Type.STRING },
                      definition: { type: Type.STRING },
                      translation: { type: Type.STRING },
                      example: { type: Type.STRING },
                      exampleTranslation: { type: Type.STRING }
                    },
                    required: ["text", "definition", "translation", "example", "exampleTranslation"]
                  }
                }
              },
              required: ["title", "english", "chinese", "vocabHighlights", "phraseHighlights", "patternHighlights"]
            }
          },
          examinerTip: { type: Type.STRING, description: "Answer Strategy and Tips in Chinese." }
        }
      }
    }
  });

  const result = JSON.parse(response.text || '{}');

  return {
    sampleAnswers: result.sampleAnswers,
    examinerTip: result.examinerTip,
    cueCard: isCueCard ? question : undefined
  };
};

export const analyzeUserPractice = async (question: string, userAnswer: string): Promise<PracticeFeedback> => {
  const ai = getClient();
  
  const prompt = `
    Role: Strict IELTS Speaking Examiner.
    Task: Analyze the candidate's answer.
    
    Question: "${question}"
    Candidate Answer: "${userAnswer}"
    
    Provide:
    1. Estimated Band Score (Range, e.g., "6.0 - 6.5").
    2. Overall Comment (in Simplified Chinese): Briefly mention strengths and 1 major weakness.
    3. Corrections: Identify up to 3 specific grammar or vocabulary mistakes. Explain why in Chinese.
    4. Better Version: Rewrite the candidate's answer to be a native-level Band 9.0 answer, keeping their original ideas but improving flow/vocab.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          estimatedBand: { type: Type.STRING },
          overallComment: { type: Type.STRING, description: "Feedback in Chinese" },
          corrections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                 original: { type: Type.STRING, description: "The user's mistake" },
                 correction: { type: Type.STRING, description: "The correct form" },
                 reason: { type: Type.STRING, description: "Explanation in Chinese" }
              },
              required: ["original", "correction", "reason"]
            }
          },
          betterVersion: { type: Type.STRING, description: "Native polished version" }
        },
        required: ["estimatedBand", "overallComment", "corrections", "betterVersion"]
      }
    }
  });

  return JSON.parse(response.text || '{}');
};

export const generateAssistantAnswer = async (questionText: string, userInstructions: string): Promise<string> => {
  const ai = getClient();
  
  const prompt = `
    Role: Expert IELTS Speaking Coach & Assistant.
    Context: The user is practicing for the IELTS Speaking question: "${questionText}".
    
    User's Input/Request: "${userInstructions}"
    
    Task:
    Act as a helpful AI tutor. Adapt your response based on the user's input type:
    
    1. **Drafting/Expansion Mode**: 
       IF the user provides ideas, keywords, or a partial story (e.g., "Talk about my grandmother", "I hate sports"), generate a full, natural Band 8.0+ spoken response based on those inputs.
    
    2. **Coach/Q&A Mode**: 
       IF the user asks a question about the topic, vocabulary, or strategy (e.g., "What are some good idioms for this?", "How do I answer if I don't know?", "Give me a pros/cons list"), answer the user's question directly and concisely.
    
    3. **Style Mode**:
       IF the user asks for a specific tone (e.g., "Make it funny", "Academic style"), generate an answer in that style.
    
    Output Rules:
    - For Mode 1 & 3: Produce a spoken-style monologue/answer.
    - For Mode 2: Provide clear, concise advice, lists, or explanations.
    - Do NOT include conversational filler like "Sure, here is your answer". Output the content directly.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
  });

  return response.text || "";
};

export const translateText = async (text: string): Promise<string> => {
  const ai = getClient();
  const prompt = `Translate the following English text to natural Simplified Chinese:\n\n"${text}"`;
  
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
  });

  return response.text || "";
};

export const lookupWord = async (word: string, context: string): Promise<WordTranslation> => {
  const ai = getClient();
  
  const prompt = `
    You are a smart dictionary helper.
    Target Word: "${word}"
    Context where it appears: "${context}"
    
    Task: Provide the Part of Speech (abbreviated, e.g., n., v., adj., adv.), IPA, a brief English definition, and a Simplified Chinese translation for this word.
    The translation and Part of Speech should fit the context provided.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          word: { type: Type.STRING },
          pos: { type: Type.STRING },
          ipa: { type: Type.STRING },
          definition: { type: Type.STRING },
          translation: { type: Type.STRING }
        },
        required: ["word", "pos", "ipa", "definition", "translation"]
      }
    }
  });

  return JSON.parse(response.text || '{}');
};

export const generateSpeech = async (text: string, voice: 'Puck' | 'Kore' | 'Charon' | 'Fenrir' | 'Zephyr' = 'Puck'): Promise<string> => {
  const ai = getClient();
  
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: {
      parts: [{ text: text }]
    },
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: voice },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error("No audio data returned from Gemini.");
  }
  return base64Audio;
}

// --- Mock Exam Logic ---

export const runMockExamTurn = async (
  history: MockExamTurn[], 
  lastUserTranscript: string
): Promise<{
  feedback: PracticeFeedback | null,
  nextExaminerText: string,
  nextStage: 'intro' | 'part1' | 'part2' | 'part3' | 'end'
}> => {
  const ai = getClient();
  
  // Construct history for context
  const conversationContext = history.map(h => 
    `${h.role.toUpperCase()}: ${h.text}`
  ).join('\n');

  // Last known stage
  const currentStage = history.length > 0 ? history[history.length - 1].stage : 'intro';

  const systemInstruction = `
    You are an official IELTS Speaking Examiner.
    Your goal is to conduct a realistic, random speaking test.
    
    Exam Flow:
    1. **Intro**: Ask for name, ID check (keep it brief), then move to Part 1.
    2. **Part 1**: Ask 3 distinct questions about common topics (Home, Work, Hobbies, etc.). Do not ask them all at once. One by one.
    3. **Part 2**: Give a Cue Card topic (e.g., "Describe a... You should say..."). Tell the user they have 1 minute to prepare (simulate this by just presenting the text) and then they should speak.
    4. **Part 3**: Ask 3-4 abstract/discussion questions related to the Part 2 topic.
    5. **End**: Conclude the exam.

    Your Task:
    1. Analyze the "Last User Input" (if it exists). Provide Band Score, Comments, Corrections, and a Better Version.
    2. Determine the "nextStage" based on the flow above.
    3. Generate the "nextExaminerText".
       - If Part 1/3: Ask the next question.
       - If Part 2: Present the FULL Cue Card topic clearly.
       - If End: Say goodbye.
    
    Rules:
    - Be polite but professional.
    - Choose random, recent IELTS topics for questions.
    - If "Last User Input" is empty (start of exam), Feedback should be null.
  `;

  const prompt = `
    Current Stage: ${currentStage}
    Conversation History:
    ${conversationContext}
    
    Last User Input: "${lastUserTranscript}"

    Generate JSON output.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
    config: {
      systemInstruction: systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          feedback: {
            type: Type.OBJECT,
            properties: {
              estimatedBand: { type: Type.STRING },
              overallComment: { type: Type.STRING },
              corrections: {
                 type: Type.ARRAY,
                 items: {
                    type: Type.OBJECT,
                    properties: {
                      original: { type: Type.STRING },
                      correction: { type: Type.STRING },
                      reason: { type: Type.STRING }
                    },
                    required: ["original", "correction", "reason"]
                 }
              },
              betterVersion: { type: Type.STRING }
            },
            nullable: true
          },
          nextExaminerText: { type: Type.STRING },
          nextStage: { type: Type.STRING, enum: ["intro", "part1", "part2", "part3", "end"] }
        },
        required: ["nextExaminerText", "nextStage"]
      }
    }
  });

  return JSON.parse(response.text || '{}');
};

export const generateOverallFeedback = async (history: MockExamTurn[]): Promise<OverallFeedback> => {
  const ai = getClient();
  
  const conversationContext = history.map(h => 
    `${h.role.toUpperCase()}: ${h.text}`
  ).join('\n');

  const prompt = `
    Role: Senior IELTS Examiner.
    Task: Provide a Final Report for the candidate based on this full Mock Exam transcript.
    
    Transcript:
    ${conversationContext}
    
    Required Output:
    1. Overall Band Score (e.g. 6.5).
    2. Scores (0-9) and brief specific comments for:
       - Fluency & Coherence
       - Lexical Resource (Vocabulary)
       - Grammatical Range & Accuracy
       - Pronunciation
    3. Final encouraging comment (in Chinese).
  `;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          band: { type: Type.STRING },
          fluency: { type: Type.STRING, description: "Score and short comment" },
          vocabulary: { type: Type.STRING, description: "Score and short comment" },
          grammar: { type: Type.STRING, description: "Score and short comment" },
          pronunciation: { type: Type.STRING, description: "Score and short comment" },
          comment: { type: Type.STRING, description: "Final summary in Chinese" }
        },
        required: ["band", "fluency", "vocabulary", "grammar", "pronunciation", "comment"]
      }
    }
  });

  return JSON.parse(response.text || '{}');
};
