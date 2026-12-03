import { describe, expect, it } from '@jest/globals'
import { findTabTitle, getRoleHomeHref, getRoleTabs, isMobileRole } from '@/constants/roleTabs'

describe('roleTabs', () => {
  it('Farm Owner, kỹ thuật viên nhà yến và Domain Expert vào được app mobile; Administrator thì không', () => {
    expect(isMobileRole('FARM_OWNER')).toBe(true)
    expect(isMobileRole('FARM_TECHNICIAN')).toBe(true)
    expect(isMobileRole('DOMAIN_EXPERT')).toBe(true)
    expect(isMobileRole('ADMIN')).toBe(false)
  })

  it('Farm Owner giữ 5 tab theo đúng thứ tự', () => {
    expect(getRoleTabs('FARM_OWNER').map(tab => tab.name)).toEqual([
      'home',
      'farms',
      'alerts',
      'analytics',
      'profile',
    ])
  })

  it('kỹ thuật viên có menu riêng: tab Công việc thay Phân tích, Cảnh báo vẫn là nút nổi giữa (M-15)', () => {
    const tabs = getRoleTabs('FARM_TECHNICIAN')
    expect(tabs.map(tab => tab.name)).toEqual(['home', 'farms', 'alerts', 'work', 'profile'])
    expect(tabs.find(tab => tab.name === 'farms')?.title).toBe('Nhà được giao')
    expect(tabs.filter(tab => tab.isFeatured).map(tab => tab.name)).toEqual(['alerts'])
    expect(getRoleTabs('FARM_OWNER').some(tab => tab.name === 'work')).toBe(false)
  })

  it('Domain Expert có cùng 5 tab và cùng nút nổi Cảnh báo với Farm Owner (một mẫu thanh tab cho mọi role)', () => {
    expect(getRoleTabs('DOMAIN_EXPERT')).toEqual(getRoleTabs('FARM_OWNER'))
    expect(findTabTitle('alerts')).toBe('Cảnh báo')
    expect(findTabTitle('farms')).toBe('Trang trại')
    expect(getRoleTabs('DOMAIN_EXPERT').filter(tab => tab.isFeatured).map(tab => tab.name)).toEqual(['alerts'])
  })

  it('role nào dùng mobile cũng có tab Tài khoản để đăng xuất', () => {
    expect(getRoleTabs('FARM_OWNER').some(tab => tab.name === 'profile')).toBe(true)
    expect(getRoleTabs('DOMAIN_EXPERT').some(tab => tab.name === 'profile')).toBe(true)
    expect(getRoleTabs('FARM_TECHNICIAN').some(tab => tab.name === 'profile')).toBe(true)
  })

  it('sau đăng nhập vào tab đầu của role; role không dùng mobile về màn đăng nhập', () => {
    expect(getRoleHomeHref('FARM_OWNER')).toBe('/(tabs)/home')
    expect(getRoleHomeHref('DOMAIN_EXPERT')).toBe('/(tabs)/home')
    expect(getRoleHomeHref('FARM_TECHNICIAN')).toBe('/(tabs)/home')
    expect(getRoleHomeHref('ADMIN')).toBe('/(auth)/login')
  })
})
