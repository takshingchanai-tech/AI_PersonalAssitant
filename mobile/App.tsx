import React from 'react'
import { NavigationContainer, DefaultTheme } from '@react-navigation/native'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { StatusBar } from 'expo-status-bar'

import ChatScreen from './src/screens/ChatScreen'
import NotesScreen from './src/screens/NotesScreen'
import TasksScreen from './src/screens/TasksScreen'
import CalendarScreen from './src/screens/CalendarScreen'
import WebsitesScreen from './src/screens/WebsitesScreen'
import { colors } from './src/theme'

const Tab = createBottomTabNavigator()

const AppTheme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.accent,
    background: colors.bgBase,
    card: colors.bgSurface,
    text: colors.textPrimary,
    border: colors.border,
    notification: colors.accent,
  },
}

type IoniconName = React.ComponentProps<typeof Ionicons>['name']

const TAB_ICONS: Record<string, { focused: IoniconName; unfocused: IoniconName }> = {
  Chat: { focused: 'chatbubble', unfocused: 'chatbubble-outline' },
  Notes: { focused: 'document-text', unfocused: 'document-text-outline' },
  Tasks: { focused: 'checkmark-circle', unfocused: 'checkmark-circle-outline' },
  Calendar: { focused: 'calendar', unfocused: 'calendar-outline' },
  Websites: { focused: 'globe', unfocused: 'globe-outline' },
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <NavigationContainer theme={AppTheme}>
        <Tab.Navigator
          screenOptions={({ route }) => ({
            headerShown: false,
            tabBarIcon: ({ focused, color, size }) => {
              const icons = TAB_ICONS[route.name] ?? { focused: 'help', unfocused: 'help-outline' }
              return (
                <Ionicons
                  name={focused ? icons.focused : icons.unfocused}
                  size={size}
                  color={color}
                />
              )
            },
            tabBarActiveTintColor: colors.accent,
            tabBarInactiveTintColor: colors.textMuted,
            tabBarStyle: {
              backgroundColor: colors.bgSurface,
              borderTopColor: colors.border,
            },
            tabBarLabelStyle: {
              fontSize: 11,
            },
          })}
        >
          <Tab.Screen name="Chat" component={ChatScreen} />
          <Tab.Screen name="Notes" component={NotesScreen} />
          <Tab.Screen name="Tasks" component={TasksScreen} />
          <Tab.Screen name="Calendar" component={CalendarScreen} />
          <Tab.Screen name="Websites" component={WebsitesScreen} />
        </Tab.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  )
}
