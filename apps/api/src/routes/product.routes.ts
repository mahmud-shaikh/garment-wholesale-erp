import { Router } from 'express'
import {
  listProducts, getProduct, createProduct, updateProduct,
  deleteProduct, addVariants, getCategories, getBrands, searchProducts,
} from '../controllers/product.controller'
import { authenticate, requireActiveSubscription } from '../middleware/auth.middleware'

const router = Router()
router.use(authenticate, requireActiveSubscription)

router.get('/search', searchProducts)
router.get('/categories', getCategories)
router.get('/brands', getBrands)
router.get('/', listProducts)
router.get('/:id', getProduct)
router.post('/', createProduct)
router.put('/:id', updateProduct)
router.delete('/:id', deleteProduct)
router.post('/:id/variants', addVariants)

export default router
