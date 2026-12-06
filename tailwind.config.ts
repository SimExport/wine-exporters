import type { Config } from "tailwindcss";

export default {
	darkMode: ["class"],
	content: [
		"./pages/**/*.{ts,tsx}",
		"./components/**/*.{ts,tsx}",
		"./app/**/*.{ts,tsx}",
		"./src/**/*.{ts,tsx}",
	],
	prefix: "",
	theme: {
		container: {
			center: true,
			padding: '2rem',
			screens: {
				'2xl': '1400px'
			}
		},
		extend: {
			fontFamily: {
				display: ['"Bricolage Grotesque"', 'Inter', 'Arial', 'sans-serif'],
				sans: ['Inter', 'Arial', 'sans-serif']
			},
			colors: {
				border: 'hsl(var(--border))',
				input: 'hsl(var(--input))',
				ring: 'hsl(var(--ring))',
				background: 'hsl(var(--background))',
				foreground: 'hsl(var(--foreground))',
				primary: {
					DEFAULT: 'hsl(var(--primary))',
					foreground: 'hsl(var(--primary-foreground))'
				},
				secondary: {
					DEFAULT: 'hsl(var(--secondary))',
					foreground: 'hsl(var(--secondary-foreground))'
				},
				destructive: {
					DEFAULT: 'hsl(var(--destructive))',
					foreground: 'hsl(var(--destructive-foreground))'
				},
				muted: {
					DEFAULT: 'hsl(var(--muted))',
					foreground: 'hsl(var(--muted-foreground))'
				},
				accent: {
					DEFAULT: 'hsl(var(--accent))',
					foreground: 'hsl(var(--accent-foreground))'
				},
				popover: {
					DEFAULT: 'hsl(var(--popover))',
					foreground: 'hsl(var(--popover-foreground))'
				},
				card: {
					DEFAULT: 'hsl(var(--card))',
					foreground: 'hsl(var(--card-foreground))'
				},
				sidebar: {
					DEFAULT: 'hsl(var(--sidebar-background))',
					foreground: 'hsl(var(--sidebar-foreground))',
					primary: 'hsl(var(--sidebar-primary))',
					'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
					accent: 'hsl(var(--sidebar-accent))',
					'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
					border: 'hsl(var(--sidebar-border))',
					ring: 'hsl(var(--sidebar-ring))'
				},
				wine: {
					50: 'hsl(var(--we-wine-50, 345 45% 95%) / <alpha-value>)',
					100: 'hsl(var(--we-wine-100, 345 45% 90%) / <alpha-value>)',
					200: 'hsl(var(--we-wine-200, 345 45% 80%) / <alpha-value>)',
					300: 'hsl(var(--we-wine-300, 345 45% 65%) / <alpha-value>)',
					400: 'hsl(var(--we-wine-400, 345 45% 50%) / <alpha-value>)',
					500: 'hsl(var(--we-wine-500, 345 45% 35%) / <alpha-value>)',
					600: 'hsl(var(--we-wine-600, 345 45% 22%) / <alpha-value>)',
					700: 'hsl(var(--we-wine-700, 345 50% 18%) / <alpha-value>)',
					800: 'hsl(var(--we-wine-800, 345 50% 15%) / <alpha-value>)',
					900: 'hsl(var(--we-wine-900, 345 55% 10%) / <alpha-value>)',
				},
				gold: {
					DEFAULT: 'hsl(var(--gold))',
					foreground: 'hsl(var(--gold-foreground))'
				},
				cream: {
					DEFAULT: 'hsl(var(--cream))',
					foreground: 'hsl(var(--cream-foreground))'
				}
			},
			borderRadius: {
				lg: 'var(--radius)',
				md: 'calc(var(--radius) - 2px)',
				sm: 'calc(var(--radius) - 4px)'
			},
			keyframes: {
				'accordion-down': {
					from: {
						height: '0'
					},
					to: {
						height: 'var(--radix-accordion-content-height)'
					}
				},
				'accordion-up': {
					from: {
						height: 'var(--radix-accordion-content-height)'
					},
					to: {
						height: '0'
					}
				},
				'pulse-ring': {
					'0%': { boxShadow: '0 0 0 0 hsl(var(--primary) / 0.45)' },
					'70%': { boxShadow: '0 0 0 10px hsl(var(--primary) / 0)' },
					'100%': { boxShadow: '0 0 0 0 hsl(var(--primary) / 0)' }
				},
				'marquee': {
					from: { transform: 'translateX(0)' },
					to: { transform: 'translateX(-50%)' }
				}
			},
			animation: {
				'accordion-down': 'accordion-down 0.2s ease-out',
				'accordion-up': 'accordion-up 0.2s ease-out',
				'pulse-ring': 'pulse-ring 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
				'marquee': 'marquee 40s linear infinite'
			}
		}
	},
	plugins: [require("tailwindcss-animate")],
} satisfies Config;
