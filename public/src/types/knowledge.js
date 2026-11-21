/**
 * 全局统一数据结构定义 (JSDoc 规范)
 * 阶段 08：数据分离与类型体系
 *
 * @typedef {Object} ApiResponse
 * @property {number} code - 200 为成功
 * @property {any} data - 数据载荷
 * @property {string} message - 描述消息
 *
 * @typedef {Object} FileNode
 * @property {string} id - 唯一标识
 * @property {string} name - 文件名
 * @property {string} path - 相对路径
 * @property {'folder' | 'markdown' | 'pdf' | 'image' | 'code' | 'other'} type - 节点类型
 * @property {number} size - 字节大小
 * @property {string} updatedAt - ISO时间戳
 * @property {FileNode[]} [children] - 子节点数组
 *
 * @typedef {Object} DocumentDetail
 * @property {string} id
 * @property {string} path
 * @property {'markdown' | 'pdf' | 'image' | 'code'} type
 * @property {string} [content]
 * @property {string} [fileUrl]
 * @property {string} [language]
 * @property {string[]} tags
 * @property {number} [size]
 * @property {string} [updatedAt]
 */

/**
 * 包装为标准 ApiResponse 响应对象
 * @template T
 * @param {T} data
 * @param {string} [message]
 * @param {number} [code]
 * @returns {ApiResponse}
 */
export function createSuccessResponse(data, message = 'success', code = 200) {
  return { code, data, message };
}

/**
 * 包装为标准错误响应对象
 * @param {string} message
 * @param {number} [code]
 * @param {any} [data]
 * @returns {ApiResponse}
 */
export function createErrorResponse(message = 'error', code = 500, data = null) {
  return { code, data, message };
}
