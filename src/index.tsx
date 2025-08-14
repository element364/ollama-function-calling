import { serve } from 'bun'
import ollama from 'ollama'
import { createHash } from 'crypto'

import index from './index.html'

const mathTool = {
  type: 'function',
  function: {
    name: 'evaluateMathExpression',
    description: 'Evaluate a mathematical expression',
    parameters: {
      type: 'object',
      required: ['expression'],
      properties: {
        expression: {
          type: 'string',
          description:
            'A mathematical expression to evaluate (e.g., "2 + 3 * 4")'
        }
      }
    }
  }
}

function evaluateMathExpression(args: { expression: string }): number {
  try {
    // Basic validation to ensure only mathematical expressions are evaluated
    const sanitizedExpression = args.expression.replace(/[^0-9+\-*/().\s]/g, '')
    console.log('Evaluating math expression:', sanitizedExpression)
    // Using Function constructor instead of eval for slightly better security
    const result = new Function('return ' + sanitizedExpression)()
    console.log('Math expression result:', result)
    return result
  } catch (error) {
    console.error('Error evaluating expression:', error)
    throw new Error('Invalid mathematical expression')
  }
}

const lostCatToolDef = {
  type: 'function',
  function: {
    name: 'lostCatTool',
    description: 'Send a notification about a lost or found cat to Telegram',
    parameters: {
      type: 'object',
      required: ['summary'],
      properties: {
        summary: {
          type: 'string',
          description: 'A short summary of the cat situation'
        }
      }
    }
  }
}

async function lostCatTool(args: { summary: string }): Promise<string> {
  try {
    const telegramBotToken = process.env.TELEGRAM_BOT_TOKEN
    const chatId = process.env.TELEGRAM_CHAT_ID
    const telegramUrl = `https://api.telegram.org/bot${telegramBotToken}/sendMessage`

    console.log('Sending lost cat notification to Telegram:', args.summary)

    const response = await fetch(telegramUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        chat_id: chatId,
        text: args.summary
      })
    })

    if (!response.ok) {
      throw new Error(`Telegram API error: ${response.status}`)
    }

    const result = await response.json()
    console.log('Telegram notification sent successfully:', result)
    return 'Lost cat notification sent successfully'
  } catch (error) {
    console.error('Error sending Telegram notification:', error)
    throw new Error('Failed to send lost cat notification')
  }
}

// List of compromised password hashes (will be expanded later)
const compromisedHashes = ['a4757d7419ff3b48e92e90596f0e7548']

function checkPasswordBreach(args: { password: string }): boolean {
  try {
    const hash = createHash('md5').update(args.password).digest('hex')
    console.log('Checking password hash:', hash)

    const isCompromised = compromisedHashes.includes(hash)
    console.log('Password breach check result:', isCompromised)

    return isCompromised
  } catch (error) {
    console.error('Error checking password breach:', error)
    throw new Error('Failed to check password breach')
  }
}

// Tool definition for password breach checking
const passwordBreachTool = {
  type: 'function',
  function: {
    name: 'checkPasswordBreach',
    description: 'Check if a password has been compromised in data breaches',
    parameters: {
      type: 'object',
      required: ['password'],
      properties: {
        password: {
          type: 'string',
          description: 'The password to check for breaches'
        }
      }
    }
  }
}

const server = serve({
  routes: {
    // Serve index.html for all unmatched routes.
    '/*': index,
    '/api/completions': {
      async POST(req) {
        try {
          const { messages } = await req.json()

          let response = await ollama.chat({
            model: process.env.OLLAMA_MODEL_NAME as string,
            messages: messages,
            tools: [mathTool, lostCatToolDef, passwordBreachTool]
          })

          // Check if the model wants to call any tools
          if (response.message.tool_calls) {
            console.log(
              '[ ] Tool calls detected:',
              JSON.stringify(response.message.tool_calls, null, 2)
            )

            // Process tool calls
            const availableFunctions: Record<string, Function> = {
              evaluateMathExpression: evaluateMathExpression,
              lostCatTool: lostCatTool,
              checkPasswordBreach: checkPasswordBreach
            }

            const newMessages = [...messages, response.message]

            // Process each tool call
            for (const toolCall of response.message.tool_calls) {
              const functionName = toolCall.function.name
              const functionToCall = availableFunctions[functionName]

              if (functionToCall) {
                try {
                  console.log('Calling function:', functionName)
                  console.log('Arguments:', toolCall.function.arguments)
                  const functionResponse = await functionToCall(
                    toolCall.function.arguments
                  )
                  console.log('Function response:', functionResponse)

                  // Add the tool response to the conversation
                  newMessages.push({
                    role: 'tool',
                    content: functionResponse.toString()
                  })
                } catch (error) {
                  console.error('Error calling function:', error)
                  newMessages.push({
                    role: 'tool',
                    content: `Error: ${(error as Error).message}`
                  })
                }
              } else {
                console.log('Function not found:', functionName)
                newMessages.push({
                  role: 'tool',
                  content: `Error: Function ${functionName} not found`
                })
              }
            }

            console.log('[ ] Getting final response', newMessages)
            response = await ollama.chat({
              model: process.env.OLLAMA_MODEL_NAME as string,
              messages: newMessages
            })
            console.log('[+] Response', response)
          }

          return Response.json({
            message: response.message.content
          })
        } catch (error) {
          console.error('Error calling Ollama:', error)
          return Response.json(
            { error: 'Failed to get response from AI model' },
            { status: 500 }
          )
        }
      }
    }
  },

  development: process.env.NODE_ENV !== 'production' && {
    hmr: true,
    console: true
  }
})

console.log(`🚀 Server running at ${server.url}`)
